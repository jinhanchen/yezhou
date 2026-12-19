using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Forms;

// One sendNativeMessage call starts one short-lived process. No listener, shell or URL handler.
internal sealed class Launcher
{
    const int MaxBytes = 8192;
    static readonly Encoding Utf8 = new UTF8Encoding(false, true);
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = MaxBytes, RecursionLimit = 3 };
    readonly string directory, extension;
    readonly Func<string, bool> confirm;
    readonly Action<string> launch;

    internal Launcher(string root, Func<string, bool> confirm, Action<string> launch)
    {
        directory = root;
        extension = new DirectoryInfo(directory).Name;
        this.confirm = confirm;
        this.launch = launch;
    }

    static bool Confirm(string path)
    {
        return MessageBox.Show(
            "允许 Orbit 在你点击小组件时打开这个程序吗？\n\n" + path +
            "\n\n请核对完整路径。只允许你信任的程序。此次确认只会绑定应用。",
            "Orbit · 确认本机应用", MessageBoxButtons.YesNo, MessageBoxIcon.Warning,
            MessageBoxDefaultButton.Button2) == DialogResult.Yes;
    }

    [STAThread]
    static int Main(string[] args)
    {
        try
        {
            var host = new Launcher(AppDomain.CurrentDomain.BaseDirectory, Confirm, LocalApp.Start);
            host.Exchange(args.Length == 0 ? "" : args[0], Console.OpenStandardInput(), Console.OpenStandardOutput());
            return 0;
        }
        catch { return 1; } // The browser may have closed its pipe. Never log a local path to stdout.
    }

    internal void Exchange(string origin, Stream input, Stream output)
    {
        object response;
        try
        {
            Require(Regex.IsMatch(extension, @"\A[a-p]{32}\z") && origin == "chrome-extension://" + extension + "/",
                "此扩展未获授权，请核对扩展 ID。");
            var reader = new BinaryReader(input);
            int size = reader.ReadInt32();
            Require(size > 0 && size <= MaxBytes, "请求大小无效。");
            byte[] bytes = reader.ReadBytes(size);
            Require(bytes.Length == size, "请求不完整。");
            var request = Json.DeserializeObject(Utf8.GetString(bytes)) as IDictionary<string, object>;
            response = new { ok = true, name = Handle(request) };
        }
        catch (InvalidDataException e) { response = new { ok = false, error = e.Message }; }
        catch (Exception) { response = new { ok = false, error = "无法访问应用，请检查路径和权限后重新绑定。" }; }
        byte[] body = Utf8.GetBytes(Json.Serialize(response));
        var writer = new BinaryWriter(output);
        writer.Write(body.Length);
        writer.Write(body);
        writer.Flush();
    }

    static string Field(IDictionary<string, object> request, string key)
    {
        if (request == null || !request.ContainsKey(key) || !(request[key] is string))
            throw new InvalidDataException("请求字段无效。");
        return (string)request[key];
    }

    string Handle(IDictionary<string, object> request)
    {
        string action = Field(request, "action"), id = Field(request, "id");
        Require(Regex.IsMatch(id, @"\A[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\z"),
            "本机绑定编号无效。");
        bool bind = action == "bind";
        Require(bind ? request.Count == 3 : action == "open" && request.Count == 2, "只支持绑定或打开本机应用。");
        // The random binding key and sealed approval never go into Orbit's JSON backup.
        string file = Path.Combine(directory, id + ".binding");
        byte[] entropy = Utf8.GetBytes(extension + ":" + id);
        string exe, approvedHash = null;
        if (bind)
        {
            Require(!File.Exists(file), "请为新绑定使用新的编号。");
            exe = LocalApp.Resolve(Field(request, "path"));
        }
        else
        {
            var info = new FileInfo(file);
            Require(info.Exists && info.Length <= 8192 && (info.Attributes & FileAttributes.ReparsePoint) == 0,
                "这台电脑没有相应的授权，请右键编辑并重新绑定。");
            string[] approval = Utf8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(file), entropy,
                DataProtectionScope.CurrentUser)).Split('\n');
            Require(approval.Length == 2, "请重新绑定本机应用。");
            exe = approval[0];
            approvedHash = approval[1];
        }
        using (FileStream stream = LocalApp.ReadLocal(exe, ".exe"))
        {
            string path = LocalApp.CheckedExecutable(stream);
            string hash;
            using (var sha = SHA256.Create()) hash = Convert.ToBase64String(sha.ComputeHash(stream));
            if (bind)
            {
                Require(confirm(path), "已取消绑定。");
                byte[] data = ProtectedData.Protect(Utf8.GetBytes(path + "\n" + hash), entropy, DataProtectionScope.CurrentUser);
                using (var saved = new FileStream(file, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                    saved.Write(data, 0, data.Length);
            }
            else
            {
                Require(exe == path && approvedHash == hash, "程序已变化，请右键编辑并重新确认绑定。");
                launch(path);
            }
            return Path.GetFileNameWithoutExtension(path);
        }
    }

    internal static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidDataException(message);
    }
}
