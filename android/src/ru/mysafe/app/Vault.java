package ru.mysafe.app;

import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Чтение зашифрованного списка логинов для автозаполнения. Формат тот же, что у базы в приложении:
 * ключ базы закрыт мастер-паролем (PBKDF2-SHA256 → AES-256-GCM), сам список зашифрован ключом базы.
 */
final class Vault {
    static final class Entry {
        String id, name, user, pass;
        final List<String> urls = new ArrayList<String>();
    }

    private Vault() {
    }

    private static byte[] b64(String s) {
        return Base64.getDecoder().decode(s);
    }

    private static byte[] gcm(byte[] key, byte[] iv, byte[] ct) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        return c.doFinal(ct);
    }

    /** Достаёт ключ базы мастер-паролем. Неверный пароль — исключение. */
    static byte[] unwrap(String password, JSONObject file) throws Exception {
        int iter = Math.min(5000000, Math.max(1000, file.optInt("iter", 250000)));
        byte[] kek = pbkdf2(password.getBytes("UTF-8"), b64(file.getString("salt")), iter);
        return gcm(kek, b64(file.getString("wrapIv")), b64(file.getString("wrapped")));
    }

    /**
     * PBKDF2-HMAC-SHA256, один блок (32 байта). Написан вручную: встроенные реализации на разных версиях Android
     * по-разному превращают нелатинские символы пароля в байты, а здесь пароль всегда идёт как UTF-8 — как в приложении.
     */
    static byte[] pbkdf2(byte[] password, byte[] salt, int iterations) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(password.length == 0 ? new byte[1] : password, "HmacSHA256"));
        mac.update(salt);
        mac.update(new byte[]{0, 0, 0, 1});
        byte[] u = mac.doFinal(), out = u.clone();
        for (int i = 1; i < iterations; i++) {
            u = mac.doFinal(u);
            for (int j = 0; j < out.length; j++) out[j] ^= u[j];
        }
        return out;
    }

    /** Расшифровывает список логинов ключом базы. */
    static List<Entry> entries(byte[] dek, JSONObject file) throws Exception {
        JSONArray a = new JSONArray(new String(gcm(dek, b64(file.getString("iv")), b64(file.getString("ct"))), "UTF-8"));
        List<Entry> out = new ArrayList<Entry>();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i);
            Entry e = new Entry();
            e.id = o.optString("i");
            e.name = o.optString("n");
            e.user = o.optString("u");
            e.pass = o.optString("p");
            JSONArray l = o.optJSONArray("l");
            if (l != null) for (int j = 0; j < l.length(); j++) e.urls.add(l.optString(j));
            out.add(e);
        }
        return out;
    }

    /** Имя сервера из адреса: без протокола, порта, пути и www. */
    static String host(String url) {
        String s = url.trim().toLowerCase(Locale.ROOT);
        int p = s.indexOf("://");
        if (p >= 0) s = s.substring(p + 3);
        for (char stop : new char[]{'/', '?', '#'}) {
            int i = s.indexOf(stop);
            if (i >= 0) s = s.substring(0, i);
        }
        int at = s.lastIndexOf('@');
        if (at >= 0) s = s.substring(at + 1);
        int colon = s.lastIndexOf(':');
        if (colon >= 0) s = s.substring(0, colon);
        if (s.startsWith("www.")) s = s.substring(4);
        return s;
    }

    /** Основной домен: mail.google.com → google.com, a.b.co.uk → b.co.uk. */
    static String base(String host) {
        String[] p = host.split("\\.");
        if (p.length <= 2) return host;
        String sld = p[p.length - 2];
        boolean twoLevel = p[p.length - 1].length() == 2 && (sld.equals("co") || sld.equals("com") || sld.equals("org") || sld.equals("net") || sld.equals("gov") || sld.equals("edu") || sld.equals("ac"));
        int n = twoLevel ? 3 : 2;
        StringBuilder b = new StringBuilder();
        for (int i = p.length - n; i < p.length; i++) {
            if (b.length() > 0) b.append('.');
            b.append(p[i]);
        }
        return b.toString();
    }

    /**
     * Подходит ли запись к месту, где просят пароль. Для сайта сравнивается основной домен.
     * Для приложения — явная привязка androidapp://пакет либо имя сайта, совпавшее с частью имени пакета (vk.com ↔ com.vk.android).
     */
    static boolean matches(Entry e, String webDomain, String pkg) {
        String web = webDomain == null || webDomain.isEmpty() ? null : base(host(webDomain));
        for (String u : e.urls) {
            String low = u.trim().toLowerCase(Locale.ROOT);
            if (low.startsWith("androidapp://")) {
                if (web == null && pkg != null && low.substring(13).equals(pkg.toLowerCase(Locale.ROOT))) return true;
                continue;
            }
            String b = base(host(low));
            if (b.isEmpty() || b.indexOf('.') < 0) continue;
            if (web != null) {
                if (b.equals(web)) return true;
                continue;
            }
            if (pkg == null) continue;
            String label = b.substring(0, b.indexOf('.'));
            if (label.length() < 2) continue;
            for (String seg : pkg.toLowerCase(Locale.ROOT).split("\\.")) {
                if (seg.equals(label) || (label.length() >= 5 && seg.contains(label))) return true;
            }
        }
        return false;
    }
}
