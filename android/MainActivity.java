package com.harvexi.localpreview;
import android.app.Activity;
import android.os.Bundle;
import android.widget.*;
import android.view.View;
import java.net.*;
import java.util.Locale;
import java.io.*;
import org.json.*;

public class MainActivity extends Activity {
    private TextView content;
    private Button refresh;
    private final boolean ar = "ar".equals(Locale.getDefault().getLanguage());
    private String label(String a,String b){ return ar ? a : b; }
    private String get(String route) throws Exception {
        HttpURLConnection c=(HttpURLConnection)new URL("http://localhost:8735/api/v1/"+route).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(4000);
        c.setReadTimeout(8000);
        try (BufferedReader in=new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"))){
            StringBuilder result=new StringBuilder();
            String line;
            while((line=in.readLine())!=null) result.append(line);
            return result.toString();
        } finally { c.disconnect(); }
    }
    private void load(){
        refresh.setEnabled(false);
        content.setText(label("جاري تحميل القراءات…","Loading readings…"));
        new Thread(()->{
            StringBuilder text=new StringBuilder();
            try {
                JSONArray fields=new JSONArray(get("fields"));
                for(int i=0;i<fields.length();i++){
                    JSONObject field=fields.getJSONObject(i);
                    JSONArray scenes=new JSONArray(get("fields/"+field.getString("id")+"/observations"));
                    JSONObject last=scenes.getJSONObject(scenes.length()-1);
                    double value=last.getJSONObject("layers").getJSONObject("NDVI").getJSONObject("summary").getDouble("mean");
                    text.append(label("حقل تجريبي ","Demo field ")).append(i+1).append("   ·   ")
                      .append(last.getString("date")).append("\nNDVI   ").append(String.format(Locale.US,"%.3f",value)).append("\n\n");
                }
                runOnUiThread(()->{content.setText(text.toString());refresh.setEnabled(true);});
            } catch(Exception e){
                runOnUiThread(()->{content.setText(label("تعذّر الاتصال بالخادم المحلي. تحقق من توصيل الجهاز.","Cannot reach local server. Check the development connection."));refresh.setEnabled(true);});
            }
        }).start();
    }
    public void onCreate(Bundle state){
        super.onCreate(state);
        LinearLayout box=new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setLayoutDirection(ar?View.LAYOUT_DIRECTION_RTL:View.LAYOUT_DIRECTION_LTR);
        box.setPadding(50,150,50,120);
        box.setBackgroundColor(0xfff6f8f0);
        TextView title=new TextView(this);
        title.setText("Harvexi\n"+label("أرشيف تجريبي محلي","Local sample archive"));
        title.setTextSize(27);title.setTextColor(0xff123d2d);
        box.addView(title);
        content=new TextView(this);
        content.setPadding(0,80,0,20);content.setTextSize(20);content.setTextColor(0xff204332);
        box.addView(content);
        refresh=new Button(this);
        refresh.setText(label("تحديث القراءات","Refresh readings"));
        refresh.setOnClickListener(v->load());
        box.addView(refresh);
        ScrollView scroll=new ScrollView(this);scroll.addView(box);
        setContentView(scroll);
        load();
    }
}
