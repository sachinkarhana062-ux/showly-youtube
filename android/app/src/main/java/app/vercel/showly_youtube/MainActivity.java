package app.vercel.showly_youtube;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

public class MainActivity extends LauncherActivity {
    private static final String BASE_URL = "https://showly-youtube.vercel.app/";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && (Intent.ACTION_SEND.equals(intent.getAction())
                || (Intent.ACTION_VIEW.equals(intent.getAction())
                    && intent.getData() != null
                    && isYouTubeHost(intent.getData().getHost())))) {
            finish();
            startActivity(intent);
        }
    }

    private boolean isYouTubeHost(String host) {
        if (host == null) return false;
        String lower = host.toLowerCase();
        return lower.equals("youtu.be")
                || lower.equals("youtube.com")
                || lower.endsWith(".youtube.com");
    }

    @Override
    protected Uri getLaunchingUrl() {
        Intent intent = getIntent();
        if (intent != null) {
            if (Intent.ACTION_SEND.equals(intent.getAction())) {
                String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
                if (sharedText == null || sharedText.trim().isEmpty()) {
                    sharedText = intent.getStringExtra(Intent.EXTRA_SUBJECT);
                }
                if (sharedText != null && !sharedText.trim().isEmpty()) {
                    return Uri.parse(BASE_URL + "?text=" + Uri.encode(sharedText.trim()));
                }
            } else if (Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null) {
                Uri data = intent.getData();
                if (isYouTubeHost(data.getHost())) {
                    return Uri.parse(BASE_URL + "?text=" + Uri.encode(data.toString()));
                }
            }
        }
        return super.getLaunchingUrl();
    }
}
