package ir.niniyar.app;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

/**
 * صفحهٔ خوش‌آمد — اولین باری که برنامه باز می‌شود.
 * هدف: قبل از هر چیز دقیقاً بگوید چه دسترسی‌هایی لازم است و چرا،
 * تا کاربر بدون سردرگمی «اجازه می‌دهم» را بزند.
 */
public class WelcomeActivity extends AppCompatActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // اگر قبلاً دیده شده، مستقیم برو سر برنامه
        if (getSharedPreferences("niniyar", MODE_PRIVATE).getBoolean("welcome_seen", false)) {
            startActivity(new Intent(this, MainActivity.class));
            finish();
            return;
        }
        setContentView(R.layout.activity_welcome);

        TextView skip = findViewById(R.id.welcomeSkip);
        Button start = findViewById(R.id.welcomeStart);

        View.OnClickListener enter = v -> {
            getSharedPreferences("niniyar", MODE_PRIVATE)
                .edit().putBoolean("welcome_seen", true).apply();
            startActivity(new Intent(WelcomeActivity.this, MainActivity.class));
            finish();
        };

        start.setOnClickListener(enter);
        skip.setOnClickListener(enter);
    }
}
