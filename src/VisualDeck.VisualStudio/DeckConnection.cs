using System;
using System.IO;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace VisualDeck.VisualStudio
{
    /// <summary>
    /// Keeps a TCP connection to the VisualDeck Stream Deck plugin and reconnects automatically.
    /// Messages are newline-delimited JSON objects.
    /// </summary>
    internal sealed class DeckConnection : IDisposable
    {
        private static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);

        private readonly OptionsPage _options;
        private readonly CancellationTokenSource _cts = new CancellationTokenSource();
        private readonly object _writeLock = new object();
        private StreamWriter _writer;

        public event Action Connected;
        public event Action<JObject> MessageReceived;

        public DeckConnection(OptionsPage options)
        {
            _options = options;
        }

        public bool IsConnected => _writer != null;

        public void Start() => _ = Task.Run(() => RunAsync(_cts.Token));

        private async Task RunAsync(CancellationToken ct)
        {
            while (!ct.IsCancellationRequested)
            {
                if (_options.Enabled)
                {
                    try
                    {
                        await ConnectAndReadAsync(ct).ConfigureAwait(false);
                    }
                    catch (Exception) when (!ct.IsCancellationRequested)
                    {
                        // Plugin not running or connection lost: retry below.
                    }
                }

                try
                {
                    await Task.Delay(3000, ct).ConfigureAwait(false);
                }
                catch (OperationCanceledException)
                {
                    return;
                }
            }
        }

        private async Task ConnectAndReadAsync(CancellationToken ct)
        {
            using (var client = new TcpClient())
            using (ct.Register(() => client.Close()))
            {
                await client.ConnectAsync(_options.Host, _options.Port).ConfigureAwait(false);
                client.NoDelay = true;

                var stream = client.GetStream();
                var reader = new StreamReader(stream, Utf8);

                // Only talk to the VisualDeck plugin: it greets with {"type":"welcome","app":"visualdeck"}.
                // Anything else on this port (e.g. another program) is left alone.
                var greeting = reader.ReadLineAsync();
                if (await Task.WhenAny(greeting, Task.Delay(3000, ct)).ConfigureAwait(false) != greeting)
                {
                    return;
                }
                var welcome = TryParse(await greeting.ConfigureAwait(false));
                if ((string)welcome?["type"] != "welcome" || (string)welcome["app"] != "visualdeck")
                {
                    return;
                }

                lock (_writeLock)
                {
                    _writer = new StreamWriter(stream, Utf8) { AutoFlush = true, NewLine = "\n" };
                }

                try
                {
                    Connected?.Invoke();

                    string line;
                    while ((line = await reader.ReadLineAsync().ConfigureAwait(false)) != null)
                    {
                        if (line.Length == 0) continue;
                        JObject msg;
                        try
                        {
                            msg = JObject.Parse(line);
                        }
                        catch (JsonException)
                        {
                            continue;
                        }
                        MessageReceived?.Invoke(msg);
                    }
                }
                finally
                {
                    lock (_writeLock)
                    {
                        _writer = null;
                    }
                }
            }
        }

        private static JObject TryParse(string line)
        {
            if (string.IsNullOrEmpty(line)) return null;
            try
            {
                return JObject.Parse(line);
            }
            catch (JsonException)
            {
                return null;
            }
        }

        public void Send(object message)
        {
            var json = JsonConvert.SerializeObject(message);
            lock (_writeLock)
            {
                if (_writer == null) return;
                try
                {
                    _writer.WriteLine(json);
                }
                catch (Exception)
                {
                    _writer = null;
                }
            }
        }

        public void Dispose()
        {
            _cts.Cancel();
        }
    }
}
