package com.pruthviraj141.save365;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class Save365WidgetWideProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(
        Context context,
        AppWidgetManager appWidgetManager,
        int[] appWidgetIds
    ) {
        updateWidgets(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (
            Intent.ACTION_BOOT_COMPLETED.equals(action) ||
            Intent.ACTION_TIME_CHANGED.equals(action) ||
            Intent.ACTION_TIMEZONE_CHANGED.equals(action) ||
            Intent.ACTION_CONFIGURATION_CHANGED.equals(action)
        ) {
            refreshAll(context);
        }
    }

    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(
            context,
            Save365WidgetWideProvider.class
        );
        int[] ids = manager.getAppWidgetIds(component);
        if (ids != null && ids.length > 0) {
            updateWidgets(context, manager, ids);
        }
    }

    private static void updateWidgets(
        Context context,
        AppWidgetManager manager,
        int[] widgetIds
    ) {
        WidgetLedgerReader.Snapshot snap = WidgetLedgerReader.read(context);
        String totalText = snap.hideWidgetTotal
            ? context.getString(R.string.widget_hidden_total)
            : WidgetLedgerReader.formatINR(snap.totalSaved);
        String countText = snap.completedCount + " / " + WidgetLedgerReader.TOTAL_BLOCKS + " blocks";

        Intent insightsIntent = new Intent(context, MainActivity.class);
        insightsIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        insightsIntent.putExtra(Save365WidgetCompactProvider.EXTRA_TAB, "insights");
        PendingIntent insightsPi = PendingIntent.getActivity(
            context,
            1002,
            insightsIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent challengeIntent = new Intent(context, MainActivity.class);
        challengeIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        challengeIntent.putExtra(Save365WidgetCompactProvider.EXTRA_TAB, "challenge");
        PendingIntent challengePi = PendingIntent.getActivity(
            context,
            1003,
            challengeIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        for (int id : widgetIds) {
            RemoteViews views = new RemoteViews(
                context.getPackageName(),
                R.layout.widget_save365_wide
            );
            views.setTextViewText(R.id.widget_wide_total, totalText);
            views.setTextViewText(R.id.widget_wide_count, countText);
            views.setProgressBar(
                R.id.widget_wide_progress,
                WidgetLedgerReader.TARGET_AMOUNT,
                snap.hideWidgetTotal ? (snap.completedCount * WidgetLedgerReader.TARGET_AMOUNT / WidgetLedgerReader.TOTAL_BLOCKS) : snap.totalSaved,
                false
            );
            views.setOnClickPendingIntent(R.id.widget_wide_root, insightsPi);
            views.setOnClickPendingIntent(R.id.widget_wide_action, challengePi);
            manager.updateAppWidget(id, views);
        }
    }
}

