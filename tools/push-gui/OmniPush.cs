// OmniPush: 찾아 바꾸기 + 푸쉬, for dist/omninexus.js only.
//
// The plugin's build (dist/omninexus.js) is pushed by the user, not by Claude: this window applies the user's own
// find/replace list to the built file, commits that one file and pushes it (main and nightly). The list, the repository
// folder and the options are kept in %APPDATA%\OmniPush\settings.xml, so they are there the next time it opens.
//
// Before any push the GitHub account the push would go out as is asked of GitHub itself (the token's own login) and
// must be the one written in the window (happydesk213124 by default); the remote must be that account's repository.
// The token comes from `gh auth token --user <account>` and goes to git through an environment variable only: it is
// never on a command line, in the log or in the settings file.
//
// Build: tools/push-gui/build.cmd (the C# compiler that ships with Windows; nothing to install). The exe is not
// committed (.gitignore).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using System.Xml.Serialization;

namespace OmniPush
{
    public class Rule
    {
        public bool Enabled = true;
        public string Find = "";
        public string Replace = "";
        public bool Regex;
    }

    public class Settings
    {
        public string RepoPath = "";
        public string Account = "happydesk213124";
        public bool PushMain = true;
        public bool PushNightly = true;
        public string CommitMessage = "dist: omninexus.js";
        public List<Rule> Rules = new List<Rule>();

        // OMNIPUSH_HOME: another folder for the settings (a test run leaves the real ones alone).
        static string Folder { get { var home = Environment.GetEnvironmentVariable("OMNIPUSH_HOME"); return !string.IsNullOrEmpty(home) ? home : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "OmniPush"); } }
        static string FilePath { get { return Path.Combine(Folder, "settings.xml"); } }
        public static string BackupPath { get { return Path.Combine(Folder, "omninexus.before.js"); } }

        public static Settings Load()
        {
            try
            {
                if (File.Exists(FilePath))
                    using (var s = File.OpenRead(FilePath)) return (Settings)new XmlSerializer(typeof(Settings)).Deserialize(s);
            }
            catch { /* a broken file starts fresh, the old one kept beside it */ try { File.Copy(FilePath, FilePath + ".broken", true); } catch { } }
            return new Settings();
        }

        public void Save()
        {
            Directory.CreateDirectory(Folder);
            var temp = FilePath + ".tmp";
            using (var s = File.Create(temp)) new XmlSerializer(typeof(Settings)).Serialize(s, this);
            if (File.Exists(FilePath)) File.Replace(temp, FilePath, null); else File.Move(temp, FilePath);
        }
    }

    public class MainForm : Form
    {
        const string Target = "dist\\omninexus.js";
        readonly Settings settings = Settings.Load();
        readonly TextBox repo = new TextBox(), find = new TextBox(), replace = new TextBox(), account = new TextBox(), message = new TextBox(), log = new TextBox();
        readonly CheckBox regex = new CheckBox(), pushMain = new CheckBox(), pushNightly = new CheckBox();
        readonly ListView list = new ListView();
        readonly SplitContainer middle = new SplitContainer { Dock = DockStyle.Fill, FixedPanel = FixedPanel.Panel1 };
        readonly Label who = new Label(), fileInfo = new Label();
        readonly List<Button> busyButtons = new List<Button>();
        bool loading;

        public MainForm()
        {
            Text = "OmniPush · omninexus.js 찾아 바꾸기 · 푸쉬";
            Font = new Font("Malgun Gothic", 9.5f);
            AutoScaleMode = AutoScaleMode.Dpi;
            ClientSize = new Size(980, 720);
            MinimumSize = new Size(820, 600);
            StartPosition = FormStartPosition.CenterScreen;

            var root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 5, Padding = new Padding(10) };
            root.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 55));
            root.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            root.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 45));
            Controls.Add(root);

            // 저장소 폴더
            var top = Row();
            top.Controls.Add(new Label { Text = "저장소 폴더", AutoSize = true, Margin = new Padding(0, 7, 6, 0) });
            repo.Width = 560;
            top.Controls.Add(repo);
            top.Controls.Add(Btn("찾아보기", (s, e) => PickRepo()));
            top.Controls.Add(Btn("새로 읽기", (s, e) => { settings.RepoPath = repo.Text.Trim(); Save(); Count(); ShowRepo(); }));
            top.Controls.Add(fileInfo);
            fileInfo.AutoSize = true; fileInfo.Margin = new Padding(8, 7, 0, 0); fileInfo.ForeColor = Color.DimGray;
            root.Controls.Add(top);

            // 찾아 바꾸기 목록과 고르는 항목의 글
            list.Dock = DockStyle.Fill; list.View = View.Details; list.CheckBoxes = true; list.FullRowSelect = true; list.HideSelection = false; list.MultiSelect = false;
            list.Columns.Add("찾을 것", 170); list.Columns.Add("바꿀 것", 120); list.Columns.Add("찾은 수", 60);
            list.ItemChecked += (s, e) => { if (loading) return; Rule(e.Item).Enabled = e.Item.Checked; Save(); };
            list.SelectedIndexChanged += (s, e) => ShowRule();
            var left = new TableLayoutPanel { Dock = DockStyle.Fill, RowCount = 2, ColumnCount = 1 };
            left.RowStyles.Add(new RowStyle(SizeType.Percent, 100)); left.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            left.Controls.Add(list);
            var listButtons = Row();
            listButtons.Controls.Add(Btn("＋ 추가", (s, e) => AddRule()));
            listButtons.Controls.Add(Btn("빼기", (s, e) => RemoveRule()));
            listButtons.Controls.Add(Btn("▲", (s, e) => MoveRule(-1)));
            listButtons.Controls.Add(Btn("▼", (s, e) => MoveRule(1)));
            left.Controls.Add(listButtons);
            middle.Panel1.Controls.Add(left);

            var right = new TableLayoutPanel { Dock = DockStyle.Fill, RowCount = 5, ColumnCount = 1 };
            right.RowStyles.Add(new RowStyle(SizeType.AutoSize)); right.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            right.RowStyles.Add(new RowStyle(SizeType.AutoSize)); right.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            right.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            right.Controls.Add(new Label { Text = "찾을 것", AutoSize = true });
            Multi(find); right.Controls.Add(find);
            right.Controls.Add(new Label { Text = "바꿀 것", AutoSize = true });
            Multi(replace); right.Controls.Add(replace);
            regex.Text = "정규식으로 (바꿀 것에서 $1 · $2로 묶은 부분을 써요)"; regex.AutoSize = true;
            right.Controls.Add(regex);
            find.TextChanged += (s, e) => EditRule();
            replace.TextChanged += (s, e) => EditRule();
            regex.CheckedChanged += (s, e) => EditRule();
            middle.Panel2.Controls.Add(right);
            root.Controls.Add(middle);

            // 바꾸기
            var doRow = Row();
            doRow.Controls.Add(Busy(Btn("찾은 수 세기", (s, e) => Count())));
            doRow.Controls.Add(Busy(Btn("바꾸기 (omninexus.js에 적용)", (s, e) => Apply(), true)));
            doRow.Controls.Add(Busy(Btn("되돌리기 (바꾸기 전으로)", (s, e) => Undo())));
            root.Controls.Add(doRow);

            // 푸쉬: 계정 · 브랜치 · 커밋 메시지
            var pushRow = Row();
            pushRow.Controls.Add(new Label { Text = "푸쉬 계정", AutoSize = true, Margin = new Padding(0, 7, 6, 0) });
            account.Width = 150; pushRow.Controls.Add(account);
            pushRow.Controls.Add(Busy(Btn("계정 확인", (s, e) => Run(() => CheckAccount(true)))));
            pushMain.Text = "main"; pushMain.AutoSize = true; pushMain.Margin = new Padding(10, 6, 0, 0); pushRow.Controls.Add(pushMain);
            pushNightly.Text = "nightly"; pushNightly.AutoSize = true; pushNightly.Margin = new Padding(6, 6, 0, 0); pushRow.Controls.Add(pushNightly);
            pushRow.Controls.Add(new Label { Text = "커밋 메시지", AutoSize = true, Margin = new Padding(10, 7, 6, 0) });
            message.Width = 200; pushRow.Controls.Add(message);
            pushRow.Controls.Add(Busy(Btn("푸쉬", (s, e) => Push(), true)));
            who.AutoSize = true; who.Margin = new Padding(0, 4, 0, 4); who.ForeColor = Color.DimGray;
            var pushBox = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill, FlowDirection = FlowDirection.TopDown, WrapContents = false };
            pushBox.Controls.Add(pushRow); pushBox.Controls.Add(who);
            root.Controls.Add(pushBox);

            log.Dock = DockStyle.Fill; log.Multiline = true; log.ReadOnly = true; log.ScrollBars = ScrollBars.Vertical; log.Font = new Font("Malgun Gothic", 9f); log.BackColor = Color.White;
            root.Controls.Add(log);

            account.TextChanged += (s, e) => { if (!loading) { settings.Account = account.Text.Trim(); Save(); } };
            message.TextChanged += (s, e) => { if (!loading) { settings.CommitMessage = message.Text; Save(); } };
            pushMain.CheckedChanged += (s, e) => { if (!loading) { settings.PushMain = pushMain.Checked; Save(); } };
            pushNightly.CheckedChanged += (s, e) => { if (!loading) { settings.PushNightly = pushNightly.Checked; Save(); } };
            repo.Leave += (s, e) => { settings.RepoPath = repo.Text.Trim(); Save(); Count(); ShowRepo(); };

            Load += (s, e) => Start();
        }

        void Start()
        {
            // Set once the window has its size: set before, the list column came out a few letters wide.
            middle.SplitterDistance = (int)(400 * DeviceDpi / 96f);
            loading = true;
            if (string.IsNullOrWhiteSpace(settings.RepoPath)) settings.RepoPath = FindRepo(AppDomain.CurrentDomain.BaseDirectory) ?? "";
            repo.Text = settings.RepoPath;
            account.Text = settings.Account;
            message.Text = settings.CommitMessage;
            pushMain.Checked = settings.PushMain;
            pushNightly.Checked = settings.PushNightly;
            foreach (var rule in settings.Rules) list.Items.Add(Item(rule));
            loading = false;
            if (list.Items.Count > 0) list.Items[0].Selected = true; else ShowRule();
            Count();
            ShowRepo();
            if (string.IsNullOrWhiteSpace(settings.RepoPath)) Say("저장소 폴더를 골라 주세요 (dist\\omninexus.js가 있는 omni-nexus 폴더).");
        }

        // ── 목록 ─────────────────────────────────────────────
        static Rule Rule(ListViewItem item) { return (Rule)item.Tag; }
        static string Short(string text) { var one = (text ?? "").Replace("\r", "").Replace("\n", "⏎"); return one.Length > 60 ? one.Substring(0, 60) + "…" : one; }
        static ListViewItem Item(Rule rule) { var item = new ListViewItem(new[] { Short(rule.Find), Short(rule.Replace), "" }) { Tag = rule, Checked = rule.Enabled }; return item; }
        Rule Picked { get { return list.SelectedItems.Count > 0 ? Rule(list.SelectedItems[0]) : null; } }

        void ShowRule()
        {
            var rule = Picked;
            loading = true;
            find.Enabled = replace.Enabled = regex.Enabled = rule != null;
            find.Text = rule != null ? rule.Find : ""; replace.Text = rule != null ? rule.Replace : ""; regex.Checked = rule != null && rule.Regex;
            loading = false;
        }
        void EditRule()
        {
            var rule = Picked;
            if (loading || rule == null) return;
            rule.Find = find.Text; rule.Replace = replace.Text; rule.Regex = regex.Checked;
            var item = list.SelectedItems[0];
            item.SubItems[0].Text = Short(rule.Find); item.SubItems[1].Text = Short(rule.Replace); item.SubItems[2].Text = "";
            Save();
        }
        void AddRule()
        {
            var rule = new Rule();
            settings.Rules.Add(rule);
            var item = Item(rule);
            list.Items.Add(item);
            item.Selected = true; item.EnsureVisible();
            Save();
            find.Focus();
        }
        void RemoveRule()
        {
            var rule = Picked;
            if (rule == null) return;
            if (MessageBox.Show(this, "이 항목을 뺄까요?\n\n찾을 것: " + Short(rule.Find), "빼기", MessageBoxButtons.YesNo) != DialogResult.Yes) return;
            var at = list.SelectedIndices[0];
            settings.Rules.Remove(rule); list.Items.RemoveAt(at);
            if (list.Items.Count > 0) list.Items[Math.Min(at, list.Items.Count - 1)].Selected = true; else ShowRule();
            Save();
        }
        void MoveRule(int by)
        {
            if (list.SelectedIndices.Count == 0) return;
            int at = list.SelectedIndices[0], to = at + by;
            if (to < 0 || to >= list.Items.Count) return;
            var rule = settings.Rules[at];
            settings.Rules.RemoveAt(at); settings.Rules.Insert(to, rule);
            loading = true;
            var item = list.Items[at]; list.Items.RemoveAt(at); list.Items.Insert(to, item);
            loading = false;
            item.Selected = true;
            Save();
        }
        void Save() { try { settings.Save(); } catch (Exception error) { Say("설정을 저장하지 못했어요: " + error.Message); } }

        // ── 찾아 바꾸기 ──────────────────────────────────────
        // The folder is read from the settings, never the box itself: git runs on a worker thread.
        string TargetPath { get { return Path.Combine(settings.RepoPath, Target); } }

        static int Matches(string text, Rule rule)
        {
            if (string.IsNullOrEmpty(rule.Find)) return 0;
            if (rule.Regex) return System.Text.RegularExpressions.Regex.Matches(text, rule.Find).Count;
            int n = 0, at = 0;
            while ((at = text.IndexOf(rule.Find, at, StringComparison.Ordinal)) >= 0) { n++; at += rule.Find.Length; }
            return n;
        }

        bool ReadTarget(out string text, out bool bom)
        {
            text = null; bom = false;
            if (!File.Exists(TargetPath)) { fileInfo.Text = "dist\\omninexus.js 없음"; return false; }
            var bytes = File.ReadAllBytes(TargetPath);
            bom = bytes.Length >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF;
            text = new UTF8Encoding(false).GetString(bytes, bom ? 3 : 0, bytes.Length - (bom ? 3 : 0));
            fileInfo.Text = string.Format("omninexus.js {0:N0} KB · {1:HH:mm:ss} 수정", bytes.Length / 1024, File.GetLastWriteTime(TargetPath));
            return true;
        }

        void Count()
        {
            string text; bool bom;
            if (!ReadTarget(out text, out bom)) { foreach (ListViewItem item in list.Items) item.SubItems[2].Text = ""; return; }
            foreach (ListViewItem item in list.Items)
            {
                try { item.SubItems[2].Text = Matches(text, Rule(item)).ToString(); }
                catch (ArgumentException) { item.SubItems[2].Text = "정규식 오류"; }
            }
        }

        void Apply()
        {
            string text; bool bom;
            if (!ReadTarget(out text, out bom)) { Say("dist\\omninexus.js를 찾지 못했어요. 저장소 폴더를 확인해 주세요."); return; }
            var rules = settings.Rules.Where(r => r.Enabled && !string.IsNullOrEmpty(r.Find)).ToList();
            if (rules.Count == 0) { Say("켜 둔 항목이 없어요."); return; }
            var before = text;
            var lines = new List<string>();
            foreach (var rule in rules)
            {
                int n;
                try { n = Matches(text, rule); } catch (ArgumentException error) { Say("정규식 오류라 멈췄어요: " + Short(rule.Find) + " · " + error.Message); return; }
                text = rule.Regex ? System.Text.RegularExpressions.Regex.Replace(text, rule.Find, rule.Replace) : text.Replace(rule.Find, rule.Replace);
                lines.Add(string.Format("  {0}회 · {1} → {2}", n, Short(rule.Find), Short(rule.Replace)));
            }
            if (text == before) { Say("바뀐 곳이 없어요 (이미 바꿨거나 찾을 것이 없어요).\r\n" + string.Join("\r\n", lines)); Count(); return; }
            // The file as it was, for 되돌리기: kept until the next 바꾸기.
            File.WriteAllBytes(Settings.BackupPath, File.ReadAllBytes(TargetPath));
            var body = new UTF8Encoding(false).GetBytes(text);
            File.WriteAllBytes(TargetPath, bom ? new byte[] { 0xEF, 0xBB, 0xBF }.Concat(body).ToArray() : body);
            Say("바꿨어요.\r\n" + string.Join("\r\n", lines));
            Count();
        }

        void Undo()
        {
            if (!File.Exists(Settings.BackupPath)) { Say("되돌릴 것이 없어요."); return; }
            if (MessageBox.Show(this, "omninexus.js를 마지막 바꾸기 전으로 되돌릴까요?", "되돌리기", MessageBoxButtons.YesNo) != DialogResult.Yes) return;
            File.Copy(Settings.BackupPath, TargetPath, true);
            Say("바꾸기 전으로 되돌렸어요.");
            Count();
        }

        // ── git · 계정 ───────────────────────────────────────
        class Result { public int Code; public string Out = ""; public string Err = ""; public string All { get { return (Out + (Err.Length > 0 ? "\n" + Err : "")).Trim(); } } }

        Result Exec(string file, string args, Dictionary<string, string> env = null)
        {
            var info = new ProcessStartInfo(file, args) { WorkingDirectory = settings.RepoPath, UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8 };
            info.EnvironmentVariables["GIT_TERMINAL_PROMPT"] = "0";
            info.EnvironmentVariables["GCM_INTERACTIVE"] = "never";
            if (env != null) foreach (var pair in env) info.EnvironmentVariables[pair.Key] = pair.Value;
            try
            {
                using (var process = Process.Start(info))
                {
                    var err = process.StandardError.ReadToEndAsync();
                    var output = process.StandardOutput.ReadToEnd();
                    process.WaitForExit();
                    return new Result { Code = process.ExitCode, Out = output, Err = err.Result };
                }
            }
            catch (Exception error) { return new Result { Code = -1, Err = file + "을(를) 실행하지 못했어요: " + error.Message }; }
        }
        Result Git(string args, Dictionary<string, string> env = null) { return Exec("git", args, env); }

        void ShowRepo()
        {
            if (!Directory.Exists(settings.RepoPath)) { who.Text = "저장소 폴더가 없어요."; return; }
            var branch = Git("rev-parse --abbrev-ref HEAD").Out.Trim();
            var name = Git("config user.name").Out.Trim();
            var origin = Git("remote get-url origin").Out.Trim();
            var dirty = Git("status --porcelain -- " + Target.Replace('\\', '/')).Out.Trim();
            var ahead = Git("rev-list --count @{u}..HEAD").Out.Trim();
            who.Text = string.Format("브랜치 {0} · 커밋 작성자 {1} · origin {2} · omninexus.js {3}{4}",
                branch, name.Length > 0 ? name : "(없음)", origin, dirty.Length > 0 ? "바뀜" : "그대로", ahead.Length > 0 && ahead != "0" ? " · 안 올린 커밋 " + ahead + "개" : "");
        }

        /// <summary>The token of the account written in the window, and the login GitHub says it belongs to.</summary>
        bool CheckAccount(bool report, Action<string> gotToken = null)
        {
            var name = settings.Account.Trim();
            if (name.Length == 0) { Say("푸쉬 계정을 적어 주세요."); return false; }
            var token = Exec("gh", "auth token --user " + name).Out.Trim();
            if (token.Length == 0) { Say("gh에 「" + name + "」 계정의 토큰이 없어요. 터미널에서 gh auth login으로 그 계정을 넣어 주세요."); return false; }
            string login;
            try
            {
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                var request = (HttpWebRequest)WebRequest.Create("https://api.github.com/user");
                request.UserAgent = "OmniPush"; request.Headers["Authorization"] = "token " + token; request.Timeout = 15000;
                using (var response = request.GetResponse())
                using (var reader = new StreamReader(response.GetResponseStream()))
                {
                    var m = System.Text.RegularExpressions.Regex.Match(reader.ReadToEnd(), "\"login\"\\s*:\\s*\"([^\"]+)\"");
                    login = m.Success ? m.Groups[1].Value : "";
                }
            }
            catch (Exception error) { Say("GitHub에 계정을 묻지 못했어요: " + error.Message); return false; }
            if (!string.Equals(login, name, StringComparison.OrdinalIgnoreCase)) { Say("계정이 달라요. 적은 계정 「" + name + "」, 토큰의 계정 「" + login + "」. 푸쉬하지 않아요."); return false; }
            var origin = Git("remote get-url origin").Out.Trim();
            if (origin.IndexOf("github.com/" + name + "/", StringComparison.OrdinalIgnoreCase) < 0 && origin.IndexOf("github.com:" + name + "/", StringComparison.OrdinalIgnoreCase) < 0)
            { Say("origin이 「" + name + "」의 저장소가 아니에요: " + origin + ". 푸쉬하지 않아요."); return false; }
            if (report) Say("계정 확인: GitHub 계정 「" + login + "」 · origin " + origin);
            if (gotToken != null) gotToken(token);
            return true;
        }

        void Push()
        {
            var branches = new List<string>();
            if (pushMain.Checked) branches.Add("main");
            if (pushNightly.Checked) branches.Add("nightly");
            if (branches.Count == 0) { Say("main · nightly 중 하나는 골라 주세요."); return; }
            var path = Target.Replace('\\', '/');
            var changed = Git("status --porcelain -- " + path).Out.Trim().Length > 0;
            var ahead = Git("rev-list --count @{u}..HEAD").Out.Trim();
            var author = Git("config user.name").Out.Trim() + " <" + Git("config user.email").Out.Trim() + ">";
            var text = string.Format("푸쉬할까요?\n\n계정: {0}\n브랜치: HEAD → {1}\n커밋: {2}\n커밋 작성자: {3}\n안 올린 커밋: {4}개",
                settings.Account, string.Join(", ", branches), changed ? "omninexus.js만 새로 커밋 (" + message.Text + ")" : "omninexus.js는 바뀐 게 없어서 새 커밋 없음", author, ahead.Length > 0 ? ahead : "?");
            if (MessageBox.Show(this, text, "푸쉬", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
            var commitMessage = message.Text.Trim().Length > 0 ? message.Text.Trim() : "dist: omninexus.js";
            Run(() =>
            {
                string token = null;
                if (!CheckAccount(true, t => token = t)) return;
                if (changed)
                {
                    // Only this one file goes in the commit, whatever else is staged or changed.
                    var msgFile = Path.GetTempFileName();
                    File.WriteAllText(msgFile, commitMessage + "\n", new UTF8Encoding(false));
                    var commit = Git("-c core.autocrlf=true commit -F \"" + msgFile + "\" --only -- " + path);
                    File.Delete(msgFile);
                    if (commit.Code != 0) { Say("커밋하지 못했어요:\r\n" + commit.All); return; }
                    Say("커밋했어요: " + Git("log --oneline -1").Out.Trim());
                }
                var refs = string.Join(" ", branches.Select(b => "HEAD:" + b));
                var env = new Dictionary<string, string> { { "OMNIPUSH_USER", settings.Account }, { "OMNIPUSH_TOKEN", token } };
                var push = Git("-c credential.helper= -c \"credential.helper=!f() { echo username=$OMNIPUSH_USER; echo password=$OMNIPUSH_TOKEN; }; f\" push origin " + refs, env);
                var said = push.All.Replace(token, "***");
                Say(push.Code == 0 ? "푸쉬했어요.\r\n" + said : "푸쉬하지 못했어요:\r\n" + said);
            });
        }

        // ── helpers ─────────────────────────────────────────
        void Run(Action work)
        {
            foreach (var b in busyButtons) b.Enabled = false;
            UseWaitCursor = true;
            new Thread(() =>
            {
                try { work(); } catch (Exception error) { Say("오류: " + error.Message); }
                BeginInvoke(new Action(() => { foreach (var b in busyButtons) b.Enabled = true; UseWaitCursor = false; ShowRepo(); Count(); }));
            }) { IsBackground = true }.Start();
        }

        void Say(string text)
        {
            if (InvokeRequired) { BeginInvoke(new Action(() => Say(text))); return; }
            log.AppendText("[" + DateTime.Now.ToString("HH:mm:ss") + "] " + text.Replace("\n", "\r\n").Replace("\r\r\n", "\r\n") + "\r\n");
        }

        void PickRepo()
        {
            using (var dialog = new FolderBrowserDialog { Description = "omni-nexus 저장소 폴더 (dist\\omninexus.js가 있는 곳)", SelectedPath = repo.Text })
            {
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                repo.Text = FindRepo(dialog.SelectedPath) ?? dialog.SelectedPath;
                settings.RepoPath = repo.Text; Save(); Count(); ShowRepo();
            }
        }

        static string FindRepo(string from)
        {
            try
            {
                for (var dir = new DirectoryInfo(from); dir != null; dir = dir.Parent)
                    if ((Directory.Exists(Path.Combine(dir.FullName, ".git")) || File.Exists(Path.Combine(dir.FullName, ".git"))) && File.Exists(Path.Combine(dir.FullName, Target)))
                        return dir.FullName;
            }
            catch { }
            return null;
        }

        static FlowLayoutPanel Row() { return new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill, WrapContents = true, Margin = new Padding(0, 4, 0, 4) }; }
        static Button Btn(string text, EventHandler click, bool primary = false)
        {
            var b = new Button { Text = text, AutoSize = true, Padding = new Padding(6, 2, 6, 2) };
            if (primary) { b.BackColor = Color.FromArgb(232, 184, 73); b.FlatStyle = FlatStyle.Flat; b.FlatAppearance.BorderSize = 0; b.Font = new Font("Malgun Gothic", 9.5f, FontStyle.Bold); }
            b.Click += click;
            return b;
        }
        Button Busy(Button b) { busyButtons.Add(b); return b; }
        static void Multi(TextBox box) { box.Multiline = true; box.Dock = DockStyle.Fill; box.ScrollBars = ScrollBars.Vertical; box.WordWrap = true; box.AcceptsReturn = true; box.AcceptsTab = true; box.Font = new Font("Consolas", 10f); }
    }

    /// <summary>
    /// OmniPushCli.exe (the same source built as a console program, CLI defined): 계정 확인 → 바꾸기 → omninexus.js만 커밋
    /// → 푸쉬, with the settings the window saved, and one word out: success or fail. Nothing of the list, of what was
    /// replaced or how much, is printed; what happened goes to %APPDATA%\OmniPush\last.log (counts and steps only).
    /// OMNIPUSH_DRYRUN=1 does everything but the push (a test run).
    /// </summary>
    static class Headless
    {
        const string Target = "dist\\omninexus.js";
        static readonly List<string> log = new List<string>();
        static string repo = "";

        static void Note(string text) { log.Add(DateTime.Now.ToString("HH:mm:ss") + " " + text); }

        static string Exec(string file, string args, out int code, Dictionary<string, string> env = null)
        {
            var info = new ProcessStartInfo(file, args) { WorkingDirectory = repo, UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8 };
            info.EnvironmentVariables["GIT_TERMINAL_PROMPT"] = "0";
            info.EnvironmentVariables["GCM_INTERACTIVE"] = "never";
            if (env != null) foreach (var pair in env) info.EnvironmentVariables[pair.Key] = pair.Value;
            try
            {
                using (var process = Process.Start(info))
                {
                    var err = process.StandardError.ReadToEndAsync();
                    var output = process.StandardOutput.ReadToEnd();
                    process.WaitForExit();
                    code = process.ExitCode;
                    return (output + "\n" + err.Result).Trim();
                }
            }
            catch (Exception error) { code = -1; return error.Message; }
        }

        static bool Fail(string why) { Note("fail: " + why); return false; }

        static bool Run()
        {
            var settings = Settings.Load();
            repo = settings.RepoPath ?? "";
            if (repo.Length == 0 || !Directory.Exists(repo)) return Fail("저장소 폴더가 없어요 (창에서 먼저 골라 주세요)");
            var path = Path.Combine(repo, Target);
            if (!File.Exists(path)) return Fail("dist\\omninexus.js가 없어요");
            int code;

            // 계정 확인: the token's own login, as GitHub says it, and the remote that account's.
            var name = (settings.Account ?? "").Trim();
            var token = Exec("gh", "auth token --user " + name, out code).Trim();
            if (code != 0 || token.Length == 0 || token.Contains(" ")) return Fail("gh에 그 계정의 토큰이 없어요");
            string login;
            try
            {
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                var request = (HttpWebRequest)WebRequest.Create("https://api.github.com/user");
                request.UserAgent = "OmniPush"; request.Headers["Authorization"] = "token " + token; request.Timeout = 15000;
                using (var response = request.GetResponse())
                using (var reader = new StreamReader(response.GetResponseStream()))
                {
                    var m = System.Text.RegularExpressions.Regex.Match(reader.ReadToEnd(), "\"login\"\\s*:\\s*\"([^\"]+)\"");
                    login = m.Success ? m.Groups[1].Value : "";
                }
            }
            catch (Exception error) { return Fail("GitHub에 계정을 묻지 못했어요: " + error.Message); }
            if (!string.Equals(login, name, StringComparison.OrdinalIgnoreCase)) return Fail("계정이 달라요");
            var origin = Exec("git", "remote get-url origin", out code).Trim();
            if (origin.IndexOf("github.com/" + name + "/", StringComparison.OrdinalIgnoreCase) < 0 && origin.IndexOf("github.com:" + name + "/", StringComparison.OrdinalIgnoreCase) < 0)
                return Fail("origin이 그 계정의 저장소가 아니에요");
            Note("계정 확인됨");

            // 바꾸기: the rules that are on, in order, as the window applies them; the file as it was kept for 되돌리기.
            var bytes = File.ReadAllBytes(path);
            var bom = bytes.Length >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF;
            var text = new UTF8Encoding(false).GetString(bytes, bom ? 3 : 0, bytes.Length - (bom ? 3 : 0));
            var before = text;
            int rules = 0;
            foreach (var rule in settings.Rules.Where(r => r.Enabled && !string.IsNullOrEmpty(r.Find)))
            {
                try { text = rule.Regex ? System.Text.RegularExpressions.Regex.Replace(text, rule.Find, rule.Replace) : text.Replace(rule.Find, rule.Replace); }
                catch (ArgumentException) { return Fail("정규식 오류가 있는 항목이 있어요"); }
                rules++;
            }
            if (text != before)
            {
                File.WriteAllBytes(Settings.BackupPath, bytes);
                var body = new UTF8Encoding(false).GetBytes(text);
                File.WriteAllBytes(path, bom ? new byte[] { 0xEF, 0xBB, 0xBF }.Concat(body).ToArray() : body);
                Note("바꿈 (켜 둔 항목 " + rules + "개)");
            }
            else Note("바뀐 곳 없음 (켜 둔 항목 " + rules + "개)");

            // 커밋: that one file only, whatever else is changed or staged.
            var file = Target.Replace('\\', '/');
            if (Exec("git", "status --porcelain -- " + file, out code).Trim().Length > 0)
            {
                var msgFile = Path.GetTempFileName();
                File.WriteAllText(msgFile, ((settings.CommitMessage ?? "").Trim().Length > 0 ? settings.CommitMessage.Trim() : "dist: omninexus.js") + "\n", new UTF8Encoding(false));
                Exec("git", "-c core.autocrlf=true commit -q -F \"" + msgFile + "\" --only -- " + file, out code);
                File.Delete(msgFile);
                if (code != 0) return Fail("커밋하지 못했어요");
                Note("커밋함");
            }
            else Note("커밋할 것 없음");

            // 푸쉬: main and nightly as the window has them, the token through the environment only.
            var refs = new List<string>();
            if (settings.PushMain) refs.Add("HEAD:main");
            if (settings.PushNightly) refs.Add("HEAD:nightly");
            if (refs.Count == 0) return Fail("main · nightly 중 하나는 골라 주세요 (창에서)");
            if (Environment.GetEnvironmentVariable("OMNIPUSH_DRYRUN") == "1") { Note("시험 실행: 푸쉬는 하지 않음"); return true; }
            var env = new Dictionary<string, string> { { "OMNIPUSH_USER", name }, { "OMNIPUSH_TOKEN", token } };
            Exec("git", "-c credential.helper= -c \"credential.helper=!f() { echo username=$OMNIPUSH_USER; echo password=$OMNIPUSH_TOKEN; }; f\" push -q origin " + string.Join(" ", refs), out code, env);
            if (code != 0) return Fail("푸쉬하지 못했어요");
            Note("푸쉬함");
            return true;
        }

        public static int RunOnce()
        {
            bool ok;
            try { ok = Run(); } catch (Exception error) { ok = Fail("오류: " + error.Message); }
            try { File.WriteAllLines(Path.Combine(Path.GetDirectoryName(Settings.BackupPath), "last.log"), log, new UTF8Encoding(false)); } catch { }
            Console.WriteLine(ok ? "success" : "fail");
            return ok ? 0 : 1;
        }
    }

    static class Program
    {
        [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

        [STAThread]
        static int Main()
        {
#if CLI
            return Headless.RunOnce();
#else
            try { SetProcessDPIAware(); } catch { }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
            return 0;
#endif
        }
    }
}
