package ru.mybudget.app;

import android.app.Activity;
import android.content.Context;
import android.content.DialogInterface;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Вход по отпечатку (Android 9+). Ключ базы хранится зашифрованным: его закрывает ключ из
 * защищённого хранилища телефона (Android Keystore), которым нельзя воспользоваться без отпечатка.
 */
final class Bio {
    /** key — ключ базы в base64 (при входе) или пустая строка (при запоминании); null — не получилось. */
    interface Result {
        void done(String key);
    }

    private static final String ALIAS = "budget_bio";
    private static final String PREFS = "bio";

    static boolean available(Activity a) {
        if (Build.VERSION.SDK_INT >= 29) {
            BiometricManager m = a.getSystemService(BiometricManager.class);
            return m != null && m.canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS;
        }
        return a.getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT);
    }

    static void clear(Context c) throws Exception {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) ks.deleteEntry(ALIAS);
    }

    static void enroll(final Activity a, final byte[] secret, final Result r) throws Exception {
        clear(a);
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setUserAuthenticationRequired(true)
            .setInvalidatedByBiometricEnrollment(true)
            .build());
        SecretKey key = g.generateKey();
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key);
        prompt(a, c, "Включить вход по отпечатку", new Done() {
            @Override
            public void ok(Cipher cipher) throws Exception {
                byte[] ct = cipher.doFinal(secret);
                a.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                    .putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                    .putString("ct", Base64.encodeToString(ct, Base64.NO_WRAP))
                    .apply();
                r.done("");
            }

            @Override
            public void fail() {
                r.done(null);
            }
        });
    }

    static void unlock(final Activity a, final Result r) throws Exception {
        SharedPreferences p = a.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String iv = p.getString("iv", null);
        final String ct = p.getString("ct", null);
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        SecretKey key = (SecretKey) ks.getKey(ALIAS, null);
        if (iv == null || ct == null || key == null) {
            r.done(null);
            return;
        }
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        try {
            c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
        } catch (Exception e) {
            // отпечатки в телефоне поменялись — сохранённый ключ больше недействителен
            clear(a);
            r.done(null);
            return;
        }
        prompt(a, c, "Подтвердите вход", new Done() {
            @Override
            public void ok(Cipher cipher) throws Exception {
                r.done(Base64.encodeToString(cipher.doFinal(Base64.decode(ct, Base64.NO_WRAP)), Base64.NO_WRAP));
            }

            @Override
            public void fail() {
                r.done(null);
            }
        });
    }

    private interface Done {
        void ok(Cipher cipher) throws Exception;

        void fail();
    }

    private static void prompt(Activity a, Cipher c, String subtitle, final Done d) {
        BiometricPrompt p = new BiometricPrompt.Builder(a)
            .setTitle("Мой бюджет")
            .setSubtitle(subtitle)
            .setNegativeButton("Ввести пароль", a.getMainExecutor(), new DialogInterface.OnClickListener() {
                @Override
                public void onClick(DialogInterface dialog, int which) {
                    d.fail();
                }
            })
            .build();
        p.authenticate(new BiometricPrompt.CryptoObject(c), new CancellationSignal(), a.getMainExecutor(),
            new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult res) {
                    try {
                        d.ok(res.getCryptoObject().getCipher());
                    } catch (Exception e) {
                        d.fail();
                    }
                }

                @Override
                public void onAuthenticationError(int code, CharSequence msg) {
                    d.fail();
                }
            });
    }

    private Bio() {
    }
}
