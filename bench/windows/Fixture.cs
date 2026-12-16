// A disposable WPF document. Only the UI Automation provider edits the form
// during a trial. The demo never opens a browser or writes a real bookmark.
using System;
using System.IO;
using System.Reflection;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Threading;

[assembly: AssemblyTitle("SkyDiveDemo")]
[assembly: AssemblyProduct("SkyDiveDemo")]

class SkyDiveDemo {
    readonly Window win;
    readonly TextBox bookmark, folder;
    readonly CheckBox pinned;
    readonly Button save, replay, fast;
    readonly DispatcherTimer timer = new DispatcherTimer();
    readonly string home = AppDomain.CurrentDomain.BaseDirectory;
    readonly int pairs = Int32.Parse(Environment.GetEnvironmentVariable("FLOW_PAIRS") ?? "0");
    int run, saves;
    bool active;
    string last = "";
    static SolidColorBrush Color(string hex) {
        return (SolidColorBrush)new BrushConverter().ConvertFromString(hex);
    }
    T Find<T>(string name) where T : class { return (T)win.FindName(name); }
    TextBlock Label(string name) { return Find<TextBlock>(name); }
    string FileName(string name) { return Path.Combine(home, name); }
    void Status(string text, string color) {
        Label("Status").Text = text;
        Label("Status").Foreground = Find<System.Windows.Shapes.Ellipse>("Light").Fill = Color(color);
    }
    void Step(int id, bool done) {
        TextBlock line = Label("Step" + id);
        line.Foreground = Color(done ? "#0B6B5B" : "#657896");
        line.Background = Color(done ? "#E4F8F1" : "#F4F7FC");
        line.Text = (done ? "✓ " : "0" + id) + line.Text.Substring(2);
    }
    void Reset(string mode) {
        active = false;
        bookmark.IsReadOnly = folder.IsReadOnly = false;
        pinned.IsEnabled = true;
        replay.IsEnabled = fast.IsEnabled = false;
        save.IsEnabled = true;
        bookmark.Text = "项目草稿";
        folder.Text = "待整理";
        pinned.IsChecked = false;
        saves = 0;
        for (int i = 1; i <= 4; i++) Step(i, false);
        Label("First").Text = Label("Total").Text = Label("Count").Text = "—";
        Label("Receipt").Text = "仅修改此示例";
        Label("Receipt").Foreground = Color("#596987");
        Label("Kind").Text = "cua_flow   /   " + mode;
        Label("Hint").Text = mode == "task" ? "预设指令逐行到达，DSH 操作左侧真实控件。" : "一次发送整份计划，每次修改后回读窗口。";
        Label("Result").Text = "正在定位窗口并进行只读预览";
        if (run > 0) Status("准备执行", "#315BCA");
        last = "";
        active = true;
        run++;
        File.WriteAllText(FileName("start-" + run), mode);
    }
    void Save() {
        if (!active) return;
        saves++;
        bool valid = bookmark.Text == "项目文档" && folder.Text == "开发资料" && pinned.IsChecked == true && saves == 1;
        Step(4, valid);
        Label("Receipt").Text = valid ? "书签已保存" : "示例值不符";
        Label("Receipt").Foreground = Color(valid ? "#087561" : "#BA491E");
        File.WriteAllText(FileName("receipt-" + run), valid ? "ok" : "invalid");
    }
    void Poll() {
        if (File.Exists(FileName("close"))) { win.Close(); return; }
        string file = FileName("result-" + run);
        if (!active || !File.Exists(file)) return;
        string data;
        try { data = File.ReadAllText(file); } catch (IOException) { return; }
        if (String.IsNullOrEmpty(data) || data == last) return;
        string[] item = data.Split('\t');
        if (item[0] == "working") {
            Status("正在执行", "#315BCA");
            Label("Result").Text = "预览通过，等待回读结果";
            last = data;
            return;
        }
        if (item.Length < 2) return;
        if (item[0] == "ok" && item.Length == 5) {
            Label("First").Text = item[1] + " ms";
            Label("Total").Text = item[2] + " ms";
            Label("Count").Text = item[3] + " / " + item[4];
            Label("Result").Text = "4 项操作已核对，网址未改动";
            Status("回读通过", "#087561");
            replay.IsEnabled = fast.IsEnabled = true;
        } else if (item[0] == "error") {
            Status("已停止", "#BA491E");
            Label("Result").Text = item[1].Substring(0, Math.Min(item[1].Length, 68));
            Label("Note").Text = "未自动重试。关闭窗口后可从命令行重新运行，查看具体报错。";
        } else return;
        last = data;
        save.IsEnabled = false;
        bookmark.IsReadOnly = folder.IsReadOnly = true;
        pinned.IsEnabled = false;
        active = false;
        if (item[0] == "ok" && run < 2 * pairs) Reset(run % 2 == 1 ? "apply" : "task");
    }
    SkyDiveDemo() {
        using (var resource = Assembly.GetExecutingAssembly().GetManifestResourceStream("Fixture.xaml"))
            win = (Window)XamlReader.Load(resource);
        bookmark = Find<TextBox>("Bookmark"); folder = Find<TextBox>("Folder");
        pinned = Find<CheckBox>("Pinned"); save = Find<Button>("Save");
        replay = Find<Button>("Replay"); fast = Find<Button>("Fast");
        bookmark.TextChanged += delegate { if (active) Step(1, bookmark.Text == "项目文档"); };
        folder.TextChanged += delegate { if (active) Step(2, folder.Text == "开发资料"); };
        pinned.Checked += delegate { if (active) Step(3, true); };
        pinned.Unchecked += delegate { if (active) Step(3, false); };
        save.Click += delegate { Save(); };
        replay.Click += delegate { Reset("task"); };
        fast.Click += delegate { Reset("apply"); };
        timer.Interval = TimeSpan.FromMilliseconds(60);
        timer.Tick += delegate { Poll(); };
        win.ContentRendered += delegate { if (run == 0) { Reset("task"); timer.Start(); } };
        win.Closed += delegate { timer.Stop(); };
        win.MaxHeight = SystemParameters.WorkArea.Height;
        win.MaxWidth = SystemParameters.WorkArea.Width;
    }
    [STAThread] static void Main() {
        try { new Application().Run(new SkyDiveDemo().win); }
        catch (Exception e) {
            File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "window-error.txt"), e.ToString());
            Environment.ExitCode = 1;
        }
    }
}
