using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace LoqiLauncher
{
    internal static class JobObjectHelper
    {
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr CreateJobObject(IntPtr lpJobAttributes, string name);

        [DllImport("kernel32.dll")]
        private static extern bool SetInformationJobObject(
            IntPtr hJob, int infoType, ref JOBOBJECT_EXTENDED_LIMIT_INFORMATION lpJobObjectInfo, uint cbJobObjectInfoLength);

        [DllImport("kernel32.dll")]
        private static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_BASIC_LIMIT_INFORMATION
        {
            public long PerProcessUserTimeLimit;
            public long PerJobUserTimeLimit;
            public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize;
            public UIntPtr MaximumWorkingSetSize;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass;
            public uint SchedulingClass;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct IO_COUNTERS
        {
            public ulong ReadOperationCount;
            public ulong WriteOperationCount;
            public ulong OtherOperationCount;
            public ulong ReadTransferCount;
            public ulong WriteTransferCount;
            public ulong OtherTransferCount;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
        {
            public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
            public IO_COUNTERS IoInfo;
            public UIntPtr ProcessMemoryLimit;
            public UIntPtr JobMemoryLimit;
            public UIntPtr PeakProcessMemoryUsed;
            public UIntPtr PeakJobMemoryUsed;
        }

        private const int JobObjectExtendedLimitInformation = 9;
        private const uint JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x2000;

        public static IntPtr CreateKillOnCloseJob()
        {
            IntPtr job = CreateJobObject(IntPtr.Zero, null);
            if (job == IntPtr.Zero) return IntPtr.Zero;

            var info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            int len = Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
            SetInformationJobObject(job, JobObjectExtendedLimitInformation, ref info, (uint)len);
            return job;
        }

        public static void Attach(IntPtr job, Process proc)
        {
            if (job != IntPtr.Zero && proc != null && !proc.HasExited)
            {
                AssignProcessToJobObject(job, proc.Handle);
            }
        }
    }

    internal sealed class TrayAppContext : ApplicationContext
    {
        private readonly string _rootDir;
        private readonly string _logsDir;
        private readonly string _url;
        private readonly bool _openBrowser;
        private readonly NotifyIcon _trayIcon;
        private readonly IntPtr _jobHandle;
        private Process _workerProc;
        private Process _apiProc;
        private StreamWriter _workerLog;
        private StreamWriter _apiLog;
        private volatile bool _exiting;

        public TrayAppContext(string rootDir, string url, bool openBrowser)
        {
            _rootDir = rootDir;
            _logsDir = Path.Combine(rootDir, "data", "logs");
            _url = url;
            _openBrowser = openBrowser;
            _jobHandle = JobObjectHelper.CreateKillOnCloseJob();

            Directory.CreateDirectory(_logsDir);

            Icon appIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath) ?? SystemIcons.Application;
            var menu = new ContextMenuStrip();
            menu.Items.Add("Open Dashboard", null, (s, e) => OpenDashboard());
            menu.Items.Add("Open Logs Folder", null, (s, e) => OpenLogs());
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Quit LOQI Transcribe", null, (s, e) => ShutdownAndExit());

            _trayIcon = new NotifyIcon
            {
                Icon = appIcon,
                Text = "LOQI Transcribe (Starting...)",
                ContextMenuStrip = menu,
                Visible = true
            };
            _trayIcon.DoubleClick += (s, e) => OpenDashboard();

            StartBackendProcesses();
            var monitor = new Thread(WaitForReadyAndMonitor) { IsBackground = true };
            monitor.Start();
        }

        private Dictionary<string, string> BuildChildEnv()
        {
            var env = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            string envFile = Path.Combine(_rootDir, ".env");
            if (File.Exists(envFile))
            {
                foreach (string rawLine in File.ReadAllLines(envFile))
                {
                    string line = rawLine.Trim();
                    if (line.Length == 0 || line.StartsWith("#")) continue;
                    int eq = line.IndexOf('=');
                    if (eq <= 0) continue;
                    string key = line.Substring(0, eq).Trim();
                    string val = line.Substring(eq + 1).Trim();
                    if (key.Length > 0) env[key] = val;
                }
            }

            if (!env.ContainsKey("HF_HUB_OFFLINE")) env["HF_HUB_OFFLINE"] = "1";
            env["PYANNOTE_METRICS_ENABLED"] = "0";
            env["PYTHONUNBUFFERED"] = "1";
            if (!env.ContainsKey("APP_HOST")) env["APP_HOST"] = "127.0.0.1";
            if (!env.ContainsKey("APP_PORT")) env["APP_PORT"] = "8000";
            return env;
        }

        private Process StartLoggedPython(string args, string logFileName, out StreamWriter writer)
        {
            string pyExe = Path.Combine(_rootDir, ".venv", "Scripts", "python.exe");
            string logPath = Path.Combine(_logsDir, logFileName);
            writer = new StreamWriter(new FileStream(logPath, FileMode.Create, FileAccess.Write, FileShare.ReadWrite), Encoding.UTF8)
            {
                AutoFlush = true
            };
            StreamWriter capturedWriter = writer;

            var psi = new ProcessStartInfo
            {
                FileName = pyExe,
                Arguments = args,
                WorkingDirectory = _rootDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8,
                StandardErrorEncoding = Encoding.UTF8
            };

            foreach (var kv in BuildChildEnv())
            {
                psi.EnvironmentVariables[kv.Key] = kv.Value;
            }

            var proc = new Process { StartInfo = psi, EnableRaisingEvents = true };
            object sync = new object();
            proc.OutputDataReceived += (s, e) =>
            {
                if (e.Data != null) { lock (sync) { try { capturedWriter.WriteLine(e.Data); } catch { } } }
            };
            proc.ErrorDataReceived += (s, e) =>
            {
                if (e.Data != null) { lock (sync) { try { capturedWriter.WriteLine(e.Data); } catch { } } }
            };

            proc.Start();
            JobObjectHelper.Attach(_jobHandle, proc);
            proc.BeginOutputReadLine();
            proc.BeginErrorReadLine();
            return proc;
        }

        private void StartBackendProcesses()
        {
            _workerProc = StartLoggedPython("-m backend.worker", "worker.log", out _workerLog);
            _apiProc = StartLoggedPython(
                "-m uvicorn backend.app.api:create_default_app --factory --host 127.0.0.1 --port 8000",
                "api.log",
                out _apiLog);
        }

        private void WaitForReadyAndMonitor()
        {
            bool opened = false;
            for (int i = 0; i < 60 && !_exiting; i++)
            {
                if (Program.IsServerHealthy(_url, 800))
                {
                    _trayIcon.Text = "LOQI Transcribe (Running on 127.0.0.1:8000)";
                    if (_openBrowser && !opened)
                    {
                        opened = true;
                        OpenDashboard();
                    }
                    return;
                }
                Thread.Sleep(500);
            }

            if (!_exiting)
            {
                _trayIcon.Text = "LOQI Transcribe (Check logs)";
                _trayIcon.ShowBalloonTip(4000, "LOQI Transcribe", "Server is taking longer than expected. Right-click tray icon to check logs.", ToolTipIcon.Warning);
            }
        }

        private void OpenDashboard()
        {
            try { Process.Start(new ProcessStartInfo(_url) { UseShellExecute = true }); } catch { }
        }

        private void OpenLogs()
        {
            try { Process.Start(new ProcessStartInfo(_logsDir) { UseShellExecute = true }); } catch { }
        }

        private static void KillTree(Process proc)
        {
            if (proc == null) return;
            try
            {
                if (!proc.HasExited)
                {
                    var tk = new ProcessStartInfo("taskkill", "/T /F /PID " + proc.Id)
                    {
                        CreateNoWindow = true,
                        UseShellExecute = false
                    };
                    using (var p = Process.Start(tk))
                    {
                        if (p != null) p.WaitForExit(3000);
                    }
                }
            }
            catch { }
        }

        private void ShutdownAndExit()
        {
            if (_exiting) return;
            _exiting = true;
            _trayIcon.Visible = false;

            KillTree(_apiProc);
            KillTree(_workerProc);

            try { if (_apiLog != null) _apiLog.Dispose(); } catch { }
            try { if (_workerLog != null) _workerLog.Dispose(); } catch { }

            ExitThread();
        }
    }

    internal static class Program
    {
        public static bool IsServerHealthy(string baseUrl, int timeoutMs)
        {
            try
            {
                var req = (HttpWebRequest)WebRequest.Create(baseUrl.TrimEnd('/') + "/api/health");
                req.Method = "GET";
                req.Timeout = timeoutMs;
                req.ReadWriteTimeout = timeoutMs;
                using (var resp = (HttpWebResponse)req.GetResponse())
                {
                    return (int)resp.StatusCode == 200;
                }
            }
            catch
            {
                return false;
            }
        }

        [STAThread]
        private static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool openBrowser = true;
            foreach (string arg in args)
            {
                if (string.Equals(arg, "--no-browser", StringComparison.OrdinalIgnoreCase))
                {
                    openBrowser = false;
                }
            }

            string rootDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
            string url = "http://127.0.0.1:8000";

            if (IsServerHealthy(url, 1000))
            {
                if (openBrowser)
                {
                    try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
                }
                return;
            }

            string pyExe = Path.Combine(rootDir, ".venv", "Scripts", "python.exe");
            string distIndex = Path.Combine(rootDir, "frontend", "dist", "index.html");
            if (!File.Exists(pyExe))
            {
                MessageBox.Show(
                    "Python virtual environment not found at:\n" + pyExe + "\n\nRun 'uv sync' in the project folder first.",
                    "LOQI Transcribe",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return;
            }
            if (!File.Exists(distIndex))
            {
                MessageBox.Show(
                    "Frontend build not found at:\n" + distIndex + "\n\nRun 'npm run build' inside frontend\\ first.",
                    "LOQI Transcribe",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return;
            }

            Application.Run(new TrayAppContext(rootDir, url, openBrowser));
        }
    }
}
