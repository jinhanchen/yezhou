using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

internal static class LauncherTests
{
    static readonly string Dir = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Origin = "chrome-extension://" + new DirectoryInfo(Dir).Name + "/";
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    static int assertions, prompts, launches;
    static bool consent;
    static readonly string Program = Path.Combine(Environment.SystemDirectory, "notepad.exe");
    static readonly Launcher Host = new Launcher(Dir,
        path => { prompts++; Check(SamePath(path), "Unexpected confirmation target"); return consent; },
        path => { launches++; Check(SamePath(path), "Unexpected launch target"); });

    static bool SamePath(string path) { return String.Equals(Program, path, StringComparison.OrdinalIgnoreCase); }
    static void Check(bool condition, string description)
    {
        assertions++;
        if (!condition) throw new Exception(description);
    }

    static void Request(object body, bool expect, string origin = null, int extra = 0)
    {
        var input = new MemoryStream();
        var writer = new BinaryWriter(input);
        byte[] data = Encoding.UTF8.GetBytes(Json.Serialize(body));
        writer.Write(data.Length + extra);
        writer.Write(data);
        input.Position = 0;
        var output = new MemoryStream();
        Host.Exchange(origin ?? Origin, input, output);
        output.Position = 0;
        var reader = new BinaryReader(output);
        string result = Encoding.UTF8.GetString(reader.ReadBytes(reader.ReadInt32()));
        Check(output.Position == output.Length, "Trailing response bytes");
        var response = (IDictionary<string, object>)Json.DeserializeObject(result);
        Check((bool)response["ok"] == expect, "Unexpected reply to " + Json.Serialize(body) + " -> " + result);
        Check(response.ContainsKey(expect ? "name" : "error") && !result.Contains(":\\"),
            "Native response structure");
    }

    static byte[] Link(string path, bool wide, int extraFlags = 0)
    {
        using (var buffer = new MemoryStream())
        {
            var writer = new BinaryWriter(buffer);
            writer.Write(76);
            writer.Write(new Guid("00021401-0000-0000-c000-000000000046").ToByteArray());
            writer.Write((wide ? 130 : 2) | extraFlags);
            writer.Write(new byte[52]);
            int header = wide ? 36 : 28;
            byte[] name = (wide ? Encoding.Unicode : Encoding.Default).GetBytes(path + "\0");
            writer.Write(header + name.Length + 2);
            writer.Write(header);
            writer.Write(1);
            writer.Write(0);
            writer.Write(header);
            writer.Write(0);
            writer.Write(header + name.Length);
            if (wide) { writer.Write(header); writer.Write(header + name.Length); }
            writer.Write(name);
            writer.Write((short)0);
            return buffer.ToArray();
        }
    }

    static int Main()
    {
        try
        {
            Check(new DirectoryInfo(Dir).Parent.Name == ".checks", "Run only inside .checks");
            string id = Guid.NewGuid().ToString(), another = Guid.NewGuid().ToString();
            var bind = new { action = "bind", id, path = Program };
            var open = new { action = "open", id };
            Request(bind, false, Origin + "x");
            Request(bind, false, "https://example.org/");
            Request(bind, false, extra: 1);
            Request(bind, false, extra: 8193);
            Request(new { action = "open", id = "../../other" }, false);
            Request(new { action = "bind", id, path = Program, args = "unexpected" }, false);
            Request(new { action = "open", id, path = Program }, false);
            Request(new { action = "bind", id, path = new string[] { Program } }, false);
            Request(open, false);

            foreach (string path in new[] {
                @"\\example.invalid\app.exe", @"\\?\C:\Program Files\app.exe", @"c:\NUL.exe", @"C:\a.exe:b.exe",
                @"C:\..\a.exe", @"C:\Apps\demo\u202E.exe".Replace("\\u202E", "\u202E"),
                "notepad.exe", Program + " /x", @"https://example.org/app.exe", Program + ".cmd",
                Path.Combine(Environment.SystemDirectory, "cmd.exe") })
                Request(new { action = "bind", id, path }, false);
            Check(prompts == 0 && launches == 0, "Invalid requests reached the UI");

            string shortcut = Path.Combine(Dir, "local-test.lnk");
            File.WriteAllBytes(shortcut, Link(Program, true, 32));
            Request(new { action = "bind", id, path = shortcut }, false);
            string networkPath = LocalApp.Shortcut(Link(@"\\example.invalid\share\app.exe", false));
            Request(new { action = "bind", id, path = networkPath }, false);
            File.WriteAllBytes(shortcut, new byte[80]);
            Request(new { action = "bind", id, path = shortcut }, false);
            Check(prompts == 0 && launches == 0, "Bad shortcut reached the UI");
            Check(LocalApp.Shortcut(Link(Program, false)) == Program, "ANSI shortcut");
            Check(LocalApp.Shortcut(Link(@"C:\应用 程序\参考.exe", true)) == @"C:\应用 程序\参考.exe", "Unicode shortcut");

            Request(bind, false);
            Request(open, false);
            Check(prompts == 1 && launches == 0 && !File.Exists(Path.Combine(Dir, id + ".binding")), "Cancel was ignored");
            consent = true;
            File.WriteAllBytes(shortcut, Link(Program, true));
            Request(new { action = "bind", id, path = shortcut }, true);
            Check(prompts == 2 && launches == 0, "Bind launched the program");
            File.WriteAllBytes(shortcut, new byte[80]);
            Request(open, true);
            Request(bind, false);
            Check(prompts == 2 && launches == 1, "Changed link or reused key was trusted");
            string saved = Path.Combine(Dir, id + ".binding");
            File.Copy(saved, Path.Combine(Dir, another + ".binding"));
            Request(new { action = "open", id = another }, false);
            File.WriteAllBytes(saved, new byte[80]);
            Request(open, false);
            Check(launches == 1, "Invalid approval authorized launch");
            Console.WriteLine("PASS {0} isolated assertions, both prompt and launch mocked", assertions);
            return 0;
        }
        catch (Exception error) { Console.Error.WriteLine(error); return 1; }
    }
}
