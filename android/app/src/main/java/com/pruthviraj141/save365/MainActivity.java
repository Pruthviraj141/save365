package com.pruthviraj141.save365;

import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private String pendingLaunchTab = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(Save365NativePlugin.class);
        super.onCreate(savedInstanceState);
        applyInitialThemeBars();
        captureLaunchTab(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureLaunchTab(intent);
    }

    private void captureLaunchTab(Intent intent) {
        if (intent == null) return;
        String tab = intent.getStringExtra(Save365WidgetCompactProvider.EXTRA_TAB);
        if ("insights".equals(tab) || "challenge".equals(tab)) {
            pendingLaunchTab = tab;
        }
    }

    public String consumePendingLaunchTab() {
        String tab = pendingLaunchTab;
        pendingLaunchTab = null;
        return tab;
    }

    private void applyInitialThemeBars() {
        try {
            WidgetLedgerReader.Snapshot snap = WidgetLedgerReader.read(this);
            boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
            boolean dark = "dark".equals(snap.theme) || ("system".equals(snap.theme) && night);
            int bg = Color.parseColor(dark ? "#191B20" : "#F7F5F0");
            Window window = getWindow();
            window.getDecorView().setBackgroundColor(bg);
            if (Build.VERSION.SDK_INT < 35) {
                window.setStatusBarColor(bg);
                window.setNavigationBarColor(bg);
            }
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(
                window,
                window.getDecorView()
            );
            if (controller != null) {
                controller.setAppearanceLightStatusBars(!dark);
                controller.setAppearanceLightNavigationBars(!dark);
            }
        } catch (Exception ignored) {
            // Safe fallback
        }
    }
}
