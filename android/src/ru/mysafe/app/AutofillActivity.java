package ru.mysafe.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.service.autofill.Dataset;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.autofill.AutofillId;
import android.view.autofill.AutofillManager;
import android.view.autofill.AutofillValue;
import android.view.inputmethod.EditorInfo;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.RemoteViews;
import android.widget.TextView;

import java.io.File;
import java.io.FileInputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.json.JSONArray;
import org.json.JSONObject;

/** Окно автозаполнения: открыть базу (отпечаток или мастер-пароль), выбрать запись, вернуть логин и пароль в поля. */
public class AutofillActivity extends Activity {
    private JSONObject file;
    private String pkg, web;
    private AutofillId userId, passId;
    private LinearLayout root;
    private final Handler ui = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        Intent in = getIntent();
        pkg = in.getStringExtra("pkg");
        web = in.getStringExtra("web");
        userId = in.getParcelableExtra("user");
        passId = in.getParcelableExtra("pass");
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int p = dp(20);
        root.setPadding(p, p, p, p);
        setContentView(root, new ViewGroup.LayoutParams(dp(320), ViewGroup.LayoutParams.WRAP_CONTENT));
        try {
            File f = new File(getFilesDir(), AutofillSvc.FILE);
            byte[] b = new byte[(int) f.length()];
            FileInputStream s = new FileInputStream(f);
            try {
                int n = 0;
                while (n < b.length) {
                    int k = s.read(b, n, b.length - n);
                    if (k < 0) break;
                    n += k;
                }
            } finally {
                s.close();
            }
            file = new JSONObject(new String(b, "UTF-8"));
        } catch (Exception e) {
            finish();
            return;
        }
        boolean bio = false;
        try {
            bio = Build.VERSION.SDK_INT >= 28 && Bio.available(this) && getSharedPreferences("bio", Context.MODE_PRIVATE).contains("ct");
        } catch (Throwable e) {
            // без отпечатка
        }
        if (!bio) {
            askPassword(null);
            return;
        }
        try {
            Bio.unlock(this, new Bio.Result() {
                @Override
                public void done(String key) {
                    if (key == null) {
                        askPassword(null);
                        return;
                    }
                    try {
                        showList(Vault.entries(Base64.decode(key, Base64.NO_WRAP), file));
                    } catch (Exception e) {
                        askPassword(null);
                    }
                }
            });
        } catch (Throwable e) {
            askPassword(null);
        }
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private TextView text(String s, float size, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        if (bold) t.setTypeface(null, android.graphics.Typeface.BOLD);
        t.setPadding(0, 0, 0, dp(8));
        return t;
    }

    private String where() {
        if (web != null && !web.isEmpty()) return "Сайт: " + web;
        try {
            PackageManager pm = getPackageManager();
            return "Приложение: " + pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0));
        } catch (Exception e) {
            return "Приложение: " + pkg;
        }
    }

    private void askPassword(String error) {
        root.removeAllViews();
        root.addView(text("🔐 Мой сейф", 20, true));
        root.addView(text(where(), 14, false));
        final EditText pw = new EditText(this);
        pw.setHint("Мастер-пароль");
        pw.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        pw.setImeOptions(EditorInfo.IME_ACTION_DONE);
        pw.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        root.addView(pw);
        final TextView err = text(error == null ? "" : error, 14, false);
        err.setTextColor(0xffcf3a3a);
        root.addView(err);
        final Button ok = new Button(this);
        ok.setText("Открыть");
        root.addView(ok);
        ok.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                final String password = pw.getText().toString();
                if (password.isEmpty()) return;
                ok.setEnabled(false);
                ok.setText("Проверяю…");
                new Thread(new Runnable() { // вывод ключа из пароля намеренно медленный — не на главном потоке
                    @Override
                    public void run() {
                        List<Vault.Entry> list = null;
                        try {
                            list = Vault.entries(Vault.unwrap(password, file), file);
                        } catch (Throwable e) {
                            // неверный пароль
                        }
                        final List<Vault.Entry> result = list;
                        ui.post(new Runnable() {
                            @Override
                            public void run() {
                                if (isFinishing()) return;
                                if (result == null) askPassword("Неверный пароль");
                                else showList(result);
                            }
                        });
                    }
                }).start();
            }
        });
        pw.requestFocus();
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE);
    }

    private static String label(Vault.Entry e) {
        return e.name + (e.user.isEmpty() ? "" : "\n" + e.user);
    }

    private void showList(final List<Vault.Entry> all) {
        final List<Vault.Entry> match = new ArrayList<Vault.Entry>();
        for (Vault.Entry e : all) if (Vault.matches(e, web, pkg)) match.add(e);
        if (match.size() == 1) { // подошла ровно одна запись — подставляем сразу
            fill(match.get(0), false);
            return;
        }
        root.removeAllViews();
        root.addView(text("🔐 Мой сейф", 20, true));
        root.addView(text(where(), 14, false));
        final boolean none = match.isEmpty();
        final CheckBox remember = new CheckBox(this);
        remember.setText("Запомнить выбор для этого " + (web != null && !web.isEmpty() ? "сайта" : "приложения"));
        remember.setChecked(true);
        final List<Vault.Entry> shown = new ArrayList<Vault.Entry>(none ? all : match);
        final List<String> labels = new ArrayList<String>();
        for (Vault.Entry e : shown) labels.add(label(e));
        final ArrayAdapter<String> adapter = new ArrayAdapter<String>(this, android.R.layout.simple_list_item_1, labels);
        if (none) {
            root.addView(text(all.isEmpty() ? "В базе пока нет логинов." : "Подходящей записи не нашлось — выберите вручную:", 14, false));
            EditText q = new EditText(this);
            q.setHint("Поиск");
            q.setSingleLine(true);
            q.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
            root.addView(q);
            q.addTextChangedListener(new TextWatcher() {
                @Override
                public void beforeTextChanged(CharSequence s, int a, int b, int c) {
                }

                @Override
                public void onTextChanged(CharSequence s, int a, int b, int c) {
                }

                @Override
                public void afterTextChanged(Editable s) {
                    String needle = s.toString().trim().toLowerCase(Locale.ROOT);
                    shown.clear();
                    labels.clear();
                    for (Vault.Entry e : all) {
                        if (needle.isEmpty() || (e.name + " " + e.user + " " + e.urls).toLowerCase(Locale.ROOT).contains(needle)) {
                            shown.add(e);
                            labels.add(label(e));
                        }
                    }
                    adapter.notifyDataSetChanged();
                }
            });
        }
        ListView lv = new ListView(this);
        lv.setAdapter(adapter);
        root.addView(lv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(Math.min(320, 64 * Math.max(1, Math.min(5, all.size()))))));
        if (none && !all.isEmpty()) root.addView(remember);
        lv.setOnItemClickListener(new AdapterView.OnItemClickListener() {
            @Override
            public void onItemClick(AdapterView<?> parent, View view, int pos, long id) {
                if (pos >= 0 && pos < shown.size()) fill(shown.get(pos), none && remember.isChecked());
            }
        });
        Button cancel = new Button(this);
        cancel.setText("Отмена");
        cancel.setGravity(Gravity.CENTER);
        root.addView(cancel);
        cancel.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                finish();
            }
        });
    }

    /** Возвращает системе логин и пароль для найденных полей. link — запомнить привязку записи к этому месту. */
    private void fill(Vault.Entry e, boolean link) {
        try {
            if (link) remember(e.id, web != null && !web.isEmpty() ? Vault.host(web) : "androidapp://" + pkg);
            RemoteViews row = new RemoteViews(getPackageName(), android.R.layout.simple_list_item_1);
            row.setTextViewText(android.R.id.text1, e.name);
            Dataset.Builder d = new Dataset.Builder(row);
            if (userId != null) d.setValue(userId, AutofillValue.forText(e.user));
            if (passId != null) d.setValue(passId, AutofillValue.forText(e.pass));
            Intent out = new Intent();
            out.putExtra(AutofillManager.EXTRA_AUTHENTICATION_RESULT, d.build());
            setResult(RESULT_OK, out);
        } catch (Throwable t) {
            setResult(RESULT_CANCELED);
        }
        finish();
    }

    /** Привязки копятся здесь, а в базу их дописывает само приложение при следующем открытии. */
    private void remember(String id, String url) throws Exception {
        SharedPreferences sp = getSharedPreferences("autofill", Context.MODE_PRIVATE);
        JSONArray a = new JSONArray(sp.getString("links", "[]"));
        if (a.length() >= 50) return;
        a.put(new JSONObject().put("id", id).put("url", url));
        sp.edit().putString("links", a.toString()).apply();
    }
}
