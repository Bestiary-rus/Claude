package ru.mysafe.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/** Напоминания о датах. Будильники ставит AlarmManager; при срабатывании показывается уведомление. */
public class NotifReceiver extends BroadcastReceiver {
    static final String CHANNEL = "dates";
    private static final String PREFS = "notif";

    static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Даты и напоминания", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Дни рождения, праздники и памятные даты");
            nm.createNotificationChannel(ch);
        }
    }

    private static PendingIntent pi(Context ctx, String id, JSONObject o) {
        Intent i = new Intent(ctx, NotifReceiver.class).setAction("ru.mysafe.SHOW");
        i.putExtra("id", id);
        i.putExtra("title", o.optString("title", "Напоминание"));
        i.putExtra("text", o.optString("text", ""));
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(ctx, id.hashCode(), i, flags);
    }

    /** Переставляет все будильники по присланному списку. json: [{id, at(ms), title, text}]. */
    static void schedule(Context ctx, String json) {
        ensureChannel(ctx);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            for (String old : sp.getString("ids", "").split(",")) // снимаем прежние
                if (!old.isEmpty()) am.cancel(pi(ctx, old, new JSONObject()));
        } catch (Throwable e) {
            // нечего снимать
        }
        StringBuilder ids = new StringBuilder();
        long now = System.currentTimeMillis();
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length() && i < 60; i++) {
                JSONObject o = a.getJSONObject(i);
                long at = o.optLong("at", 0);
                String id = o.optString("id", "");
                if (id.isEmpty() || at <= now) continue;
                PendingIntent p = pi(ctx, id, o);
                if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
                else am.set(AlarmManager.RTC_WAKEUP, at, p);
                if (ids.length() > 0) ids.append(',');
                ids.append(id);
            }
        } catch (Throwable e) {
            // кривой список — просто ничего не ставим
        }
        sp.edit().putString("ids", ids.toString()).putString("list", json).apply();
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            // после перезагрузки телефона будильники сбрасываются — ставим заново из сохранённого списка
            schedule(ctx, ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("list", "[]"));
            return;
        }
        ensureChannel(ctx);
        String id = intent.getStringExtra("id");
        String title = intent.getStringExtra("title");
        String text = intent.getStringExtra("text");
        if (title == null) title = "Напоминание";
        if (text == null) text = "";
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName()); // включённый сейчас значок (см. «живой значок»)
        if (open == null) open = new Intent(ctx, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent tap = PendingIntent.getActivity(ctx, 1, open, flags);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(ctx, CHANNEL) : new Notification.Builder(ctx);
        b.setSmallIcon(R.drawable.ic_notif).setContentTitle(title).setContentText(text).setAutoCancel(true).setContentIntent(tap);
        if (text.length() > 40) b.setStyle(new Notification.BigTextStyle().bigText(text));
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(id == null ? 1 : Math.abs(id.hashCode()), b.build());
    }
}
