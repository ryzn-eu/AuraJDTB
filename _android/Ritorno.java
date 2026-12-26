package it.auratv.fallback;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

// A one-shot Chrome Custom Tab. Only the public movie slug crosses this boundary.
public final class Ritorno extends Activity {
    private static final String EXTRA = "android.support.customtabs.extra.";

    private Bitmap arrow() {
        int size = Math.round(24 * getResources().getDisplayMetrics().density);
        Bitmap icon = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(icon);
        canvas.scale(size / 24f, size / 24f);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(Color.WHITE);
        paint.setStrokeWidth(2.4f);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
        Path path = new Path();
        path.moveTo(11, 5);
        path.lineTo(4, 12);
        path.lineTo(11, 19);
        canvas.drawPath(path, paint);
        canvas.drawLine(4, 12, 21, 12, paint);
        return icon;
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        try {
            Uri data = getIntent().getData();
            if (saved != null || !Intent.ACTION_VIEW.equals(getIntent().getAction()) || data == null ||
                !"auratv-fallback".equals(data.getScheme()) || !"play".equals(data.getEncodedAuthority()) ||
                data.getEncodedQuery() != null || data.getEncodedFragment() != null) return;
            String path = data.getEncodedPath();
            if (path == null || !path.matches("/[a-z0-9][a-z0-9_-]{0,179}")) return;
            Uri film = Uri.parse("https://www.rakuten.tv/it/player/movies/stream" + path);
            Intent tab = new Intent(Intent.ACTION_VIEW, film).setPackage("com.android.chrome");
            Bundle session = new Bundle();
            session.putBinder(EXTRA + "SESSION", null);
            tab.putExtras(session);
            tab.putExtra(EXTRA + "CLOSE_BUTTON_ICON", arrow());
            tab.putExtra(EXTRA + "TOOLBAR_COLOR", Color.rgb(9,11,17));
            tab.putExtra(EXTRA + "ENABLE_URLBAR_HIDING", false);
            tab.putExtra("androidx.browser.customtabs.extra.CLOSE_BUTTON_POSITION", 1);
            startActivity(tab);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Chrome non disponibile. Usa Indietro per tornare ad Aura TV.", Toast.LENGTH_LONG).show();
        } finally {
            finish();
        }
    }
}
