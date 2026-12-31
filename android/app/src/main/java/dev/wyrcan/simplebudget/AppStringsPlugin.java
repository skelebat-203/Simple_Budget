package dev.wyrcan.simplebudget;

import android.content.Context;
import android.content.res.Configuration;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Locale;

/** Hands the web app its words in the phone's language (the web_ string resources, which Play translates). */
@CapacitorPlugin(name = "AppStrings")
public class AppStringsPlugin extends Plugin {
    private static final String STRING_PREFIX = "web_"; // must match build.gradle
    private static final String ENGLISH = "en";

    @PluginMethod
    public void load(PluginCall call) {
        Context context = getContext();
        JSArray keys = call.getArray("keys");
        Configuration config = new Configuration(context.getResources().getConfiguration());
        config.setLocale(Locale.ENGLISH);
        Context english = context.createConfigurationContext(config);
        JSObject strings = new JSObject();
        boolean translated = false;
        for (int i = 0; keys != null && i < keys.length(); i++) {
            String key = keys.optString(i);
            int id = context.getResources().getIdentifier(STRING_PREFIX + key, "string", context.getPackageName());
            if (id == 0) continue;
            String value = context.getString(id);
            translated = translated || !value.equals(english.getString(id));
            strings.put(key, value);
        }
        JSObject result = new JSObject();
        result.put("strings", strings);
        result.put("lang", translated ? context.getResources().getConfiguration().getLocales().get(0).toLanguageTag() : ENGLISH);
        call.resolve(result);
    }
}
