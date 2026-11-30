package ru.mybudget.app;

import android.app.Activity;
import android.content.DialogInterface;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;

/** Вход по отпечатку. Класс используется только на Android 9 и новее. */
final class Bio {
    interface Result {
        void done(boolean ok);
    }

    static boolean available(Activity a) {
        if (Build.VERSION.SDK_INT >= 29) {
            BiometricManager m = a.getSystemService(BiometricManager.class);
            return m != null && m.canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS;
        }
        return a.getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT);
    }

    static void ask(Activity a, final Result r) {
        BiometricPrompt p = new BiometricPrompt.Builder(a)
            .setTitle("Мой бюджет")
            .setSubtitle("Подтвердите вход")
            .setNegativeButton("Ввести пароль", a.getMainExecutor(), new DialogInterface.OnClickListener() {
                @Override
                public void onClick(DialogInterface d, int which) {
                    r.done(false);
                }
            })
            .build();
        p.authenticate(new CancellationSignal(), a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult res) {
                r.done(true);
            }

            @Override
            public void onAuthenticationError(int code, CharSequence msg) {
                r.done(false);
            }
        });
    }

    private Bio() {
    }
}
