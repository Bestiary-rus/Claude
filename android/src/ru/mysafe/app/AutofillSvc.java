package ru.mysafe.app;

import android.app.PendingIntent;
import android.app.assist.AssistStructure;
import android.content.Intent;
import android.os.Build;
import android.os.CancellationSignal;
import android.service.autofill.AutofillService;
import android.service.autofill.Dataset;
import android.service.autofill.FillCallback;
import android.service.autofill.FillContext;
import android.service.autofill.FillRequest;
import android.service.autofill.FillResponse;
import android.service.autofill.SaveCallback;
import android.service.autofill.SaveRequest;
import android.text.InputType;
import android.util.Pair;
import android.view.View;
import android.view.ViewStructure;
import android.view.autofill.AutofillId;
import android.widget.RemoteViews;

import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Служба автозаполнения (Android 8+). Находит на экране поля логина и пароля и предлагает строку «Мой сейф».
 * Сами пароли служба не знает: по нажатию открывается окно, где базу нужно открыть отпечатком или мастер-паролем.
 */
public class AutofillSvc extends AutofillService {
    static final String FILE = "autofill.json";

    /** Найденные на экране поля. */
    static final class Found {
        AutofillId user, pass;
        String webDomain;
        private final List<AutofillId> texts = new ArrayList<AutofillId>();
        private AutofillId userHint, lastTextBeforePass;
    }

    @Override
    public void onFillRequest(FillRequest request, CancellationSignal cancel, FillCallback callback) {
        try {
            List<FillContext> ctx = request.getFillContexts();
            AssistStructure st = ctx.get(ctx.size() - 1).getStructure();
            String pkg = st.getActivityComponent().getPackageName();
            if (getPackageName().equals(pkg) || !new File(getFilesDir(), FILE).exists()) {
                callback.onSuccess(null);
                return;
            }
            Found f = find(st);
            if (f.user == null && f.pass == null) {
                callback.onSuccess(null);
                return;
            }
            Intent i = new Intent(this, AutofillActivity.class);
            i.putExtra("pkg", pkg);
            i.putExtra("web", f.webDomain);
            i.putExtra("user", f.user);
            i.putExtra("pass", f.pass);
            int flags = PendingIntent.FLAG_CANCEL_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent pi = PendingIntent.getActivity(this, (int) (System.nanoTime() & 0x7fffffff), i, flags);
            RemoteViews row = new RemoteViews(getPackageName(), android.R.layout.simple_list_item_1);
            row.setTextViewText(android.R.id.text1, "🔐 Мой сейф — подставить пароль");
            Dataset.Builder d = new Dataset.Builder(row);
            if (f.user != null) d.setValue(f.user, null);
            if (f.pass != null) d.setValue(f.pass, null);
            d.setAuthentication(pi.getIntentSender());
            callback.onSuccess(new FillResponse.Builder().addDataset(d.build()).build());
        } catch (Throwable e) {
            callback.onSuccess(null);
        }
    }

    @Override
    public void onSaveRequest(SaveRequest request, SaveCallback callback) {
        callback.onSuccess(); // новые пароли добавляются в самом приложении
    }

    static Found find(AssistStructure st) {
        Found f = new Found();
        for (int i = 0; i < st.getWindowNodeCount(); i++) walk(st.getWindowNodeAt(i).getRootViewNode(), f);
        if (f.pass != null) f.user = f.userHint != null ? f.userHint : f.lastTextBeforePass;
        else f.user = f.userHint; // страница, где сначала спрашивают только логин
        return f;
    }

    private static void walk(AssistStructure.ViewNode n, Found f) {
        if (n == null) return;
        if (f.webDomain == null && n.getWebDomain() != null && !n.getWebDomain().isEmpty()) f.webDomain = n.getWebDomain();
        AutofillId id = n.getAutofillId();
        if (id != null && n.getAutofillType() == View.AUTOFILL_TYPE_TEXT && n.getVisibility() == View.VISIBLE) {
            int kind = kind(n);
            if (kind == 2) {
                if (f.pass == null) f.pass = id;
            } else if (kind >= 0 && f.pass == null) {
                // всё, что стоит перед полем пароля: ближайшее текстовое поле — скорее всего логин
                f.lastTextBeforePass = id;
                if (kind == 1) f.userHint = id;
            }
        }
        for (int i = 0; i < n.getChildCount(); i++) walk(n.getChildAt(i), f);
    }

    /** 2 — пароль, 1 — логин (почта, телефон), 0 — просто текстовое поле, -1 — не поле ввода. */
    private static int kind(AssistStructure.ViewNode n) {
        String[] hints = n.getAutofillHints();
        if (hints != null) for (String h : hints) {
            String s = h.toLowerCase(Locale.ROOT);
            if (s.contains("password")) return s.contains("new") ? -1 : 2;
            if (s.contains("username") || s.contains("email") || s.contains("phone")) return 1;
        }
        String htmlType = null, htmlMeta = "";
        ViewStructure.HtmlInfo html = n.getHtmlInfo();
        if (html != null) {
            if (!"input".equalsIgnoreCase(html.getTag())) return -1;
            List<Pair<String, String>> attrs = html.getAttributes();
            if (attrs != null) for (Pair<String, String> a : attrs) {
                if (a.first == null || a.second == null) continue;
                String k = a.first.toLowerCase(Locale.ROOT), v = a.second.toLowerCase(Locale.ROOT);
                if (k.equals("type")) htmlType = v;
                else if (k.equals("name") || k.equals("id") || k.equals("autocomplete") || k.equals("placeholder")) htmlMeta += " " + v;
            }
            if ("password".equals(htmlType)) return htmlMeta.contains("new-password") ? -1 : 2;
            if (htmlType != null && !htmlType.equals("text") && !htmlType.equals("email") && !htmlType.equals("tel")) return -1;
            if ("email".equals(htmlType) || "tel".equals(htmlType) || userLike(htmlMeta)) return 1;
            return 0;
        }
        String cls = n.getClassName() == null ? "" : n.getClassName();
        if (!cls.contains("EditText") && !cls.contains("TextInput") && !cls.contains("AutoComplete")) return -1;
        int t = n.getInputType(), c = t & InputType.TYPE_MASK_CLASS, v = t & InputType.TYPE_MASK_VARIATION;
        if (c == InputType.TYPE_CLASS_TEXT && (v == InputType.TYPE_TEXT_VARIATION_PASSWORD || v == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD || v == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD)) return 2;
        if (c == InputType.TYPE_CLASS_NUMBER && v == InputType.TYPE_NUMBER_VARIATION_PASSWORD) return 2;
        String meta = (n.getIdEntry() == null ? "" : n.getIdEntry()) + " " + (n.getHint() == null ? "" : n.getHint());
        if (userLike(meta.toLowerCase(Locale.ROOT))) return 1;
        if (c == InputType.TYPE_CLASS_TEXT && (v == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS || v == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS)) return 1;
        if (c == InputType.TYPE_CLASS_PHONE) return 1;
        return c == InputType.TYPE_CLASS_TEXT ? 0 : -1;
    }

    private static boolean userLike(String s) {
        return s.contains("user") || s.contains("login") || s.contains("email") || s.contains("e-mail") || s.contains("phone") || s.contains("identifier")
            || s.contains("логин") || s.contains("почт") || s.contains("телефон");
    }
}
