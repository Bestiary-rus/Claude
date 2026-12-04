package ru.mysafe.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.app.NotificationManager;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.view.autofill.AutofillManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;


/** Оболочка: показывает safe.html из assets и даёт ему файлы, камеру, отпечаток, сеть для облака, буфер обмена и цвет системных панелей. */
public class MainActivity extends Activity {
    private static final int REQ_OPEN = 1;
    private static final int REQ_SAVE = 2;
    private static final int REQ_BACKUP = 3;
    private static final int REQ_CAMERA = 8;

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private Uri cameraUri;
    private String pendingText;
    private byte[] pendingBytes;
    /** Копия базы пишется в выбранный файл по кускам — так влезают и файлы на сотни мегабайт. */
    private final Object saveLock = new Object();
    private OutputStream saveOut;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private Runnable clipClear;
    /** Странице нужна камера (сканер QR-кодов 2FA) — ждём ответа на системный запрос разрешения. */
    private PermissionRequest camRequest;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient() {
            /* Программа работает без интернета. В сеть страница ходит только за значками сайтов (картинки с сервиса
               значков Яндекса, выключаются в настройках) — любой другой запрос получает пустой ответ и никуда не уходит. */
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                String sch = u.getScheme() == null ? "" : u.getScheme().toLowerCase(java.util.Locale.ROOT);
                if (!sch.equals("http") && !sch.equals("https")) return null;
                if (faviconRequest(r)) return null;
                return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", null, new ByteArrayInputStream(new byte[0]));
            }
            /* Страница никогда не уходит со своего файла: ссылки на сайты открываются во внешнем браузере. */
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                String sch = u.getScheme() == null ? "" : u.getScheme().toLowerCase(java.util.Locale.ROOT);
                if (sch.equals("file")) return false;
                if (sch.equals("http") || sch.equals("https")) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { toast("Нет приложения, чтобы открыть ссылку"); }
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                try {
                    startActivityForResult(chooser(p), REQ_OPEN);
                } catch (Exception e) {
                    fileCallback = null;
                    dropCameraUri();
                    cb.onReceiveValue(null);
                    toast("Не удалось открыть выбор файла");
                }
                return true;
            }

            /** Камера — для сканера QR-кодов и фото незваного гостя: только видео и только после разрешения в системе. */
            @Override
            public void onPermissionRequest(final PermissionRequest r) {
                ui.post(new Runnable() { @Override public void run() {
                    boolean video = false;
                    for (String res : r.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) video = true;
                    if (!video) { r.deny(); return; }
                    if (checkSelfPermission(android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                        return;
                    }
                    if (camRequest != null) camRequest.deny();
                    camRequest = r;
                    requestPermissions(new String[]{android.Manifest.permission.CAMERA}, REQ_CAMERA);
                } });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest r) {
                if (camRequest == r) camRequest = null;
            }
        });
        NotifReceiver.ensureChannel(this);
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.loadUrl("file:///android_asset/safe.html");
    }

    /** Выбор файла; для фото на Android 10+ дополнительно предлагается камера. */
    private Intent chooser(WebChromeClient.FileChooserParams p) {
        boolean image = false, other = false;
        java.util.LinkedHashSet<String> mimes = new java.util.LinkedHashSet<>();
        String[] types = p.getAcceptTypes();
        if (types != null) for (String t : types) {
            if (t == null || t.trim().isEmpty()) continue;
            t = t.trim().toLowerCase();
            if (t.startsWith("image/")) image = true; else other = true;
            if (t.indexOf('/') > 0) mimes.add(t); else if (t.equals(".pdf")) mimes.add("application/pdf");
        }
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
        pick.addCategory(Intent.CATEGORY_OPENABLE);
        if (image && !other) pick.setType("image/*");
        else {
            // фото или PDF-чек: показываем и картинки, и документы нужного типа
            pick.setType(mimes.size() == 1 ? mimes.iterator().next() : "*/*");
            if (mimes.size() > 1) pick.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
        }
        if (p.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        cameraUri = null;
        if (!image || Build.VERSION.SDK_INT < 29) return pick;
        Intent chooser = Intent.createChooser(pick, other ? "Фото или PDF-чек" : "Выберите снимок");
        try {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME, "check-" + System.currentTimeMillis() + ".jpg");
            v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            cameraUri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            if (cameraUri != null) {
                Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                cam.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri);
                cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
            }
        } catch (Exception e) {
            cameraUri = null;
        }
        return chooser;
    }

    private boolean cameraWrote() {
        if (cameraUri == null) return false;
        try {
            Cursor c = getContentResolver().query(cameraUri, new String[]{OpenableColumns.SIZE}, null, null, null);
            if (c == null) return false;
            try {
                return c.moveToFirst() && c.getLong(0) > 0;
            } finally {
                c.close();
            }
        } catch (Exception e) {
            return false;
        }
    }

    private void dropCameraUri() {
        if (cameraUri == null) return;
        try {
            getContentResolver().delete(cameraUri, null, null);
        } catch (Exception e) {
            // запись для несделанного снимка останется пустой — не критично
        }
        cameraUri = null;
    }

    public final class Bridge {
        @JavascriptInterface
        public void saveFile(final String name, final String text, final String mime) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    pendingText = text;
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType(mime);
                    i.putExtra(Intent.EXTRA_TITLE, name);
                    try {
                        startActivityForResult(i, REQ_SAVE);
                    } catch (Exception e) {
                        pendingText = null;
                        toast("Не удалось открыть сохранение файла");
                    }
                }
            });
        }

        /** Есть ли уже разрешение на камеру: без него снимок «незваного гостя» не делается, чтобы не показывать ему запрос. */
        @JavascriptInterface
        public boolean camAllowed() {
            return checkSelfPermission(android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public boolean bioAvailable() {
            try {
                return Build.VERSION.SDK_INT >= 28 && Bio.available(MainActivity.this);
            } catch (Throwable e) {
                return false;
            }
        }

        /** Запоминает ключ базы под защитой отпечатка. Ключ приходит в base64. */
        @JavascriptInterface
        public void bioEnroll(final String keyB64) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT < 28) throw new IllegalStateException();
                        Bio.enroll(MainActivity.this, Base64.decode(keyB64, Base64.NO_WRAP), new Bio.Result() {
                            @Override
                            public void done(String key) {
                                js("window.__bioEnrolled&&window.__bioEnrolled(" + (key != null) + ")");
                            }
                        });
                    } catch (Throwable e) {
                        js("window.__bioEnrolled&&window.__bioEnrolled(false)");
                    }
                }
            });
        }

        /** Просит отпечаток и, если он верный, отдаёт странице ключ базы. */
        @JavascriptInterface
        public void bioAuth() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT < 28) throw new IllegalStateException();
                        Bio.unlock(MainActivity.this, new Bio.Result() {
                            @Override
                            public void done(String key) {
                                // base64 состоит только из букв, цифр, + / = — в кавычках безопасно
                                js(key == null ? "window.__bio&&window.__bio(false)" : "window.__bio&&window.__bio(true,'" + key + "')");
                            }
                        });
                    } catch (Throwable e) {
                        js("window.__bio&&window.__bio(false)");
                    }
                }
            });
        }

        @JavascriptInterface
        public void bioClear() {
            try {
                Bio.clear(MainActivity.this);
            } catch (Throwable e) {
                // нечего удалять
            }
        }

        /** Копия базы: открывает окно «Сохранить как» (флешка, «Загрузки»…). Ответ — window.__saveOpen(true/false),
            потом страница шлёт куски через saveChunk и закрывает файл через saveEnd. */
        @JavascriptInterface
        public void saveBegin(final String name, final String mime) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    closeSave();
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType(mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
                    i.putExtra(Intent.EXTRA_TITLE, name);
                    try {
                        startActivityForResult(i, REQ_BACKUP);
                    } catch (Exception e) {
                        toast("Не удалось открыть сохранение файла");
                        js("window.__saveOpen&&window.__saveOpen(false)");
                    }
                }
            });
        }

        @JavascriptInterface
        public boolean saveChunk(String b64) {
            synchronized (saveLock) {
                if (saveOut == null) return false;
                try {
                    saveOut.write(Base64.decode(b64, Base64.DEFAULT));
                    return true;
                } catch (Exception e) {
                    closeSave();
                    return false;
                }
            }
        }

        @JavascriptInterface
        public boolean saveEnd() {
            synchronized (saveLock) {
                if (saveOut == null) return false;
                try {
                    saveOut.flush();
                    saveOut.close();
                    return true;
                } catch (Exception e) {
                    return false;
                } finally {
                    saveOut = null;
                }
            }
        }

        /** Сохранение двоичного файла (вложения записей); содержимое приходит в base64. */
        @JavascriptInterface
        public void saveFileB64(final String name, final String b64, final String mime) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        pendingBytes = Base64.decode(b64, Base64.DEFAULT);
                        pendingText = null;
                        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType(mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
                        i.putExtra(Intent.EXTRA_TITLE, name);
                        startActivityForResult(i, REQ_SAVE);
                    } catch (Exception e) {
                        pendingBytes = null;
                        toast("Не удалось открыть сохранение файла");
                    }
                }
            });
        }

        /** Страницы PDF картинками (JPEG в base64, JSON-массив): в WebView своего просмотра PDF нет. Файл — во временной папке и сразу удаляется. */
        @JavascriptInterface
        public String pdfPages(String b64, int maxPages, int width) {
            File f = null;
            android.os.ParcelFileDescriptor fd = null;
            android.graphics.pdf.PdfRenderer r = null;
            try {
                byte[] data = Base64.decode(b64, Base64.DEFAULT);
                f = File.createTempFile("pdf", ".pdf", getCacheDir());
                FileOutputStream o = new FileOutputStream(f);
                o.write(data);
                o.close();
                fd = android.os.ParcelFileDescriptor.open(f, android.os.ParcelFileDescriptor.MODE_READ_ONLY);
                r = new android.graphics.pdf.PdfRenderer(fd);
                org.json.JSONArray out = new org.json.JSONArray();
                int n = Math.min(r.getPageCount(), Math.max(1, Math.min(maxPages, 30)));
                int w = Math.max(120, Math.min(width, 1600));
                for (int i = 0; i < n; i++) {
                    android.graphics.pdf.PdfRenderer.Page pg = r.openPage(i);
                    int h = (int) Math.min(4000, (long) w * pg.getHeight() / Math.max(1, pg.getWidth()));
                    android.graphics.Bitmap bm = android.graphics.Bitmap.createBitmap(w, Math.max(1, h), android.graphics.Bitmap.Config.ARGB_8888);
                    bm.eraseColor(Color.WHITE);
                    pg.render(bm, null, null, android.graphics.pdf.PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                    pg.close();
                    java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                    bm.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, bo);
                    bm.recycle();
                    out.put(Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP));
                }
                return out.toString();
            } catch (Throwable e) {
                return "[]"; // защищён паролем на открытие или повреждён
            } finally {
                try { if (r != null) r.close(); } catch (Throwable e) { /* уже закрыт */ }
                try { if (fd != null) fd.close(); } catch (Throwable e) { /* уже закрыт */ }
                if (f != null) f.delete();
            }
        }

        /** Системное окно «Поделиться» с текстом (зашифрованная запись). */
        @JavascriptInterface
        public void shareText(final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_SEND);
                        i.setType("text/plain");
                        i.putExtra(Intent.EXTRA_TEXT, text);
                        startActivity(Intent.createChooser(i, "Отправить зашифрованную запись"));
                    } catch (Exception e) {
                        toast("Не удалось открыть отправку");
                    }
                }
            });
        }

        /** Выбран ли «Warden» службой автозаполнения в настройках телефона. */
        @JavascriptInterface
        public boolean autofillEnabled() {
            try {
                if (Build.VERSION.SDK_INT < 26) return false;
                AutofillManager m = getSystemService(AutofillManager.class);
                return m != null && m.isAutofillSupported() && m.hasEnabledAutofillServices();
            } catch (Throwable e) {
                return false;
            }
        }

        @JavascriptInterface
        public void autofillSettings() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT < 26) throw new IllegalStateException();
                        startActivity(new Intent(Settings.ACTION_REQUEST_SET_AUTOFILL_SERVICE, Uri.parse("package:" + getPackageName())));
                    } catch (Throwable e) {
                        toast("Откройте: Настройки телефона → Пароли и аккаунты → Автозаполнение");
                    }
                }
            });
        }

        /** Зашифрованный список логинов для службы автозаполнения. */
        @JavascriptInterface
        public void autofillPut(String json) {
            try {
                File tmp = new File(getFilesDir(), AutofillSvc.FILE + ".tmp");
                FileOutputStream out = new FileOutputStream(tmp);
                try {
                    out.write(json.getBytes("UTF-8"));
                } finally {
                    out.close();
                }
                if (!tmp.renameTo(new File(getFilesDir(), AutofillSvc.FILE))) tmp.delete();
            } catch (Exception e) {
                // в другой раз
            }
        }

        @JavascriptInterface
        public void autofillClear() {
            new File(getFilesDir(), AutofillSvc.FILE).delete();
        }

        /** «Живой значок»: какой значок поставить ("" — обычный, "snow", "cap"). Меняется, когда приложение уйдёт в фон. */
        @JavascriptInterface
        public void setAppIcon(String name) {
            getSharedPreferences("icon", Context.MODE_PRIVATE).edit().putString("want", name == null ? "" : name).apply();
        }

        /** Привязки «запись ↔ приложение или сайт», которые человек выбрал в окне автозаполнения. Отдаются один раз. */
        @JavascriptInterface
        public String autofillLinks() {
            android.content.SharedPreferences sp = getSharedPreferences("autofill", Context.MODE_PRIVATE);
            String s = sp.getString("links", "[]");
            if (!"[]".equals(s)) sp.edit().remove("links").apply();
            return s;
        }

        /** Включены ли уведомления (и дано ли разрешение на Android 13+). */
        @JavascriptInterface
        public boolean notifEnabled() {
            try {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) return false;
                NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                return nm != null && nm.areNotificationsEnabled();
            } catch (Throwable e) {
                return false;
            }
        }

        /** Просит разрешение на уведомления, а если оно уже есть — открывает их системные настройки. */
        @JavascriptInterface
        public void requestNotifications() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    NotifReceiver.ensureChannel(MainActivity.this);
                    try {
                        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 7);
                            return;
                        }
                        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                        startActivity(i);
                    } catch (Throwable e) {
                        toast("Откройте: Настройки телефона -> Приложения -> Warden -> Уведомления");
                    }
                }
            });
        }

        /** Переставляет напоминания о датах (список приходит из приложения). */
        @JavascriptInterface
        public void scheduleNotifications(final String json) {
            try {
                NotifReceiver.schedule(getApplicationContext(), json);
            } catch (Throwable e) {
                // в другой раз
            }
        }

        /** Копирует текст; если задано время, буфер обмена потом очищается (для паролей). */
        @JavascriptInterface
        public void copy(final String text, final int clearAfterSec) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    final ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    ClipData clip = ClipData.newPlainText("", text);
                    if (clearAfterSec > 0 && Build.VERSION.SDK_INT >= 24) { // просим клавиатуру и систему не показывать содержимое
                        PersistableBundle extras = new PersistableBundle();
                        extras.putBoolean("android.content.extra.IS_SENSITIVE", true);
                        clip.getDescription().setExtras(extras);
                    }
                    cm.setPrimaryClip(clip);
                    if (clipClear != null) ui.removeCallbacks(clipClear);
                    clipClear = null;
                    if (clearAfterSec <= 0) return;
                    clipClear = new Runnable() {
                        @Override
                        public void run() {
                            try {
                                if (Build.VERSION.SDK_INT >= 28) cm.clearPrimaryClip();
                                else cm.setPrimaryClip(ClipData.newPlainText("", ""));
                            } catch (Exception e) {
                                // система не дала — не критично
                            }
                        }
                    };
                    ui.postDelayed(clipClear, clearAfterSec * 1000L);
                }
            });
        }

        /** Открывает сайт в браузере, номер — в звонилке, адрес почты — в почтовом приложении. */
        @JavascriptInterface
        public void openUrl(final String url) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Uri u = Uri.parse(url);
                        String sch = u.getScheme() == null ? "" : u.getScheme();
                        if (!sch.equals("https") && !sch.equals("http") && !sch.equals("tel") && !sch.equals("mailto") && !sch.equals("sms")) return;
                        if (sch.equals("tel")) {
                            startActivity(new Intent(Intent.ACTION_DIAL, u)); // открывает набор номера, сам не звонит
                            return;
                        }
                        startActivity(new Intent(Intent.ACTION_VIEW, u));
                    } catch (Exception e) {
                        toast("Не нашлось приложения, чтобы это открыть");
                    }
                }
            });
        }

        /** Запрет снимков экрана и скрытие содержимого в списке недавних приложений. */
        @JavascriptInterface
        public void setSecure(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                }
            });
        }

        /** Полная яркость экрана, пока показывается штрихкод бонусной карты. */
        @JavascriptInterface
        public void setBright(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    WindowManager.LayoutParams lp = getWindow().getAttributes();
                    lp.screenBrightness = on ? 1f : WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
                    getWindow().setAttributes(lp);
                }
            });
        }

        /** Печать текущего экрана; в окне печати можно выбрать «Сохранить как PDF». */
        @JavascriptInterface
        public void printPage() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                        pm.print("Warden", web.createPrintDocumentAdapter("Warden"), new PrintAttributes.Builder().build());
                    } catch (Exception e) {
                        toast("Печать на этом телефоне недоступна");
                    }
                }
            });
        }

        /** Красит системные панели под тему приложения. */
        @JavascriptInterface
        public void setBars(final String statusColor, final String navColor, final boolean light) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        getWindow().setStatusBarColor(Color.parseColor(statusColor));
                        getWindow().setNavigationBarColor(Color.parseColor(navColor));
                        int flags = 0;
                        if (light) {
                            flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                            if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                        }
                        getWindow().getDecorView().setSystemUiVisibility(flags);
                    } catch (Exception e) {
                        // неизвестный цвет — оставляем как было
                    }
                }
            });
        }
    }

    private void js(String code) {
        web.evaluateJavascript(code, null);
    }

    private static final String[] ICONS = {"", "snow", "cap"};
    private static final String[] ICON_CLS = {".MainActivity", ".IconSnow", ".IconCap"};

    /** Меняем значок только в фон: лаунчер перерисует его, а открытое окно приложения при этом может закрыться. */
    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        applyIcon();
    }

    @Override
    protected void onDestroy() {
        closeSave();
        if (isFinishing()) applyIcon();
        super.onDestroy();
    }

    private void applyIcon() {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            String want = getSharedPreferences("icon", Context.MODE_PRIVATE).getString("want", "");
            int w = 0;
            for (int i = 0; i < ICONS.length; i++) if (ICONS[i].equals(want)) w = i;
            PackageManager pm = getPackageManager();
            String pkg = getPackageName();
            int cur = -1;
            for (int i = 0; i < ICONS.length; i++) {
                int st = pm.getComponentEnabledSetting(new ComponentName(pkg, pkg + ICON_CLS[i]));
                boolean on = st == PackageManager.COMPONENT_ENABLED_STATE_ENABLED || (st == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && i == 0);
                if (on && cur < 0) cur = i;
            }
            if (cur == w) return;
            // сначала включаем нужный, потом выключаем остальные — чтобы значок не пропал совсем
            pm.setComponentEnabledSetting(new ComponentName(pkg, pkg + ICON_CLS[w]),
                w == 0 ? PackageManager.COMPONENT_ENABLED_STATE_DEFAULT : PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
            for (int i = 0; i < ICONS.length; i++) {
                if (i == w) continue;
                pm.setComponentEnabledSetting(new ComponentName(pkg, pkg + ICON_CLS[i]),
                    i == 0 ? PackageManager.COMPONENT_ENABLED_STATE_DISABLED : PackageManager.COMPONENT_ENABLED_STATE_DEFAULT, PackageManager.DONT_KILL_APP);
            }
        } catch (Exception e) {
            // не вышло — остаётся прежний значок
        }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.__back?window.__back():false", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) finish();
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        super.onRequestPermissionsResult(req, perms, res);
        if (req != REQ_CAMERA || camRequest == null) return;
        PermissionRequest r = camRequest;
        camRequest = null;
        if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else r.deny();
    }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        super.onActivityResult(req, result, data);
        if (req == REQ_OPEN) {
            Uri[] uris = null;
            if (result == RESULT_OK) {
                ClipData clip = data == null ? null : data.getClipData();
                if (clip != null && clip.getItemCount() > 0) {
                    uris = new Uri[clip.getItemCount()];
                    for (int i = 0; i < uris.length; i++) uris[i] = clip.getItemAt(i).getUri();
                } else if (data != null && data.getData() != null) {
                    uris = new Uri[]{data.getData()};
                } else if (cameraWrote()) {
                    uris = new Uri[]{cameraUri};
                    cameraUri = null; // снимок сделан — оставляем его в галерее
                }
            }
            dropCameraUri();
            if (fileCallback != null) fileCallback.onReceiveValue(uris);
            fileCallback = null;
        } else if (req == REQ_BACKUP) {
            Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
            boolean ok = false;
            if (uri != null) {
                try {
                    OutputStream out = getContentResolver().openOutputStream(uri, "w");
                    if (out != null) {
                        synchronized (saveLock) { saveOut = new java.io.BufferedOutputStream(out, 1 << 20); }
                        ok = true;
                    }
                } catch (Exception e) {
                    toast("Не удалось открыть файл для записи");
                }
            }
            js("window.__saveOpen&&window.__saveOpen(" + ok + ")");
        } else if (req == REQ_SAVE) {
            Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
            String text = pendingText;
            byte[] bytes = pendingBytes;
            pendingText = null;
            pendingBytes = null;
            if (uri == null || (text == null && bytes == null)) return;
            try {
                OutputStream out = getContentResolver().openOutputStream(uri);
                try {
                    out.write(bytes != null ? bytes : text.getBytes("UTF-8"));
                } finally {
                    out.close();
                }
                toast("Файл сохранён");
            } catch (Exception e) {
                toast("Не удалось сохранить файл");
            }
        }
    }

    /** Значок сайта: только GET по https к сервису значков Яндекса (favicon.yandex.net и его поддомены). */
    static boolean faviconRequest(WebResourceRequest r) {
        Uri u = r.getUrl();
        String host = u.getHost() == null ? "" : u.getHost().toLowerCase(java.util.Locale.ROOT);
        return "GET".equalsIgnoreCase(r.getMethod()) && "https".equalsIgnoreCase(u.getScheme())
            && (host.equals("yandex.net") || host.endsWith(".yandex.net"));
    }

    private void closeSave() {
        synchronized (saveLock) {
            if (saveOut == null) return;
            try { saveOut.close(); } catch (Exception e) { /* уже закрыт */ }
            saveOut = null;
        }
    }

    private void toast(String s) {
        Toast.makeText(this, s, Toast.LENGTH_LONG).show();
    }
}
