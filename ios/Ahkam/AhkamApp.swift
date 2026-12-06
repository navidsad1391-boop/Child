import SwiftUI
import WebKit

private let siteURL = URL(string: "https://isfahanahkamtejarat.ir/")!
private let licenseURL = URL(string: "https://raw.githubusercontent.com/navidsad1391-boop/ahkam-license/main/licenses.json")!

@main
struct AhkamApp: App {
    var body: some Scene { WindowGroup { AhkamView() } }
}

struct AhkamView: View {
    @StateObject private var model = AhkamModel()
    @State private var code = ""
    var body: some View {
        VStack(spacing: 10) {
            if !model.active {
                Spacer()
                Text("ربات احکام تجارت").font(.title.bold())
                Text("کد فعال‌سازی را وارد کنید")
                TextField("کد فعال‌سازی", text: $code)
                    .textFieldStyle(.roundedBorder).autocorrectionDisabled()
                    .textInputAutocapitalization(.characters).padding(.horizontal)
                Button("ورود به ربات") { Task { await model.activate(code); if model.active { code = "" } } }
                    .buttonStyle(.borderedProminent).disabled(model.loading)
                Text("کد هر بار بررسی می‌شود و خودکار قفل نمی‌شود.").font(.caption)
                Text(model.message).foregroundColor(.red).multilineTextAlignment(.center)
                Spacer()
            } else {
                HStack {
                    Picker("حالت پخش", selection: $model.fast) {
                        Text("سریع (۴ دقیقه)").tag(true)
                        Text("ویدیوی کامل").tag(false)
                    }.disabled(model.running)
                    Button(model.running ? "توقف" : "شروع ربات") { model.toggle() }
                        .buttonStyle(.borderedProminent)
                    Button("تلاش دوباره") { model.reload() }
                }.padding(.horizontal)
                Text(model.message).font(.caption).frame(maxWidth: .infinity)
                Browser(webView: model.webView)
            }
        }.environment(\.layoutDirection, .rightToLeft)
    }
}

private struct LicenseList: Decodable { let licenses: [License] }
private struct License: Decodable { let code: String; let active: Bool; let expires: String }

@MainActor
final class AhkamModel: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate {
    @Published var active = false
    @Published var loading = false
    @Published var running = false
    @Published var fast = true
    @Published var message = ""
    let webView: WKWebView
    private var task: Task<Void, Never>?

    override init() {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
    }
    func activate(_ input: String) async {
        let code = input.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard !code.isEmpty, code.count <= 128 else { message = "کد را وارد کنید."; return }
        loading = true; defer { loading = false }
        message = "در حال بررسی…"
        do {
            var request = URLRequest(url: licenseURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12)
            request.httpMethod = "GET"
            let (data, response) = try await URLSession.shared.data(for: request)
            guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
            let list = try JSONDecoder().decode(LicenseList.self, from: data)
            guard let item = list.licenses.first(where: { $0.code.trimmingCharacters(in: .whitespacesAndNewlines).uppercased() == code }) else { message = "کد معتبر پیدا نشد."; return }
            guard item.active else { message = "این کد فعال نیست."; return }
            let formatter = DateFormatter(); formatter.locale = Locale(identifier: "en_US_POSIX")
            formatter.calendar = Calendar(identifier: .gregorian); formatter.dateFormat = "yyyy-MM-dd"; formatter.isLenient = false
            guard let date = formatter.date(from: item.expires), formatter.string(from: date) == item.expires else { message = "اطلاعات کد معتبر نیست."; return }
            guard date >= Calendar.current.startOfDay(for: Date()) else { message = "اعتبار این کد تمام شده است."; return }
            active = true; message = "وارد سایت شوید و صفحهٔ ویدیو را باز کنید."
            webView.load(URLRequest(url: siteURL))
        } catch { message = "اتصال یا بررسی کد انجام نشد؛ دوباره تلاش کنید." }
    }
    func toggle() {
        if running { stop("ربات متوقف شد."); return }
        running = true
        task = Task { await poll() }
    }
    func stop(_ text: String) {
        running = false; task?.cancel(); task = nil; message = text
        webView.evaluateJavaScript("document.querySelector('video')?.pause()", completionHandler: nil)
    }
    func reload() { stop("در حال بارگذاری دوباره…"); webView.reload() }
    private func pause(_ seconds: UInt64) async { try? await Task.sleep(nanoseconds: seconds * 1_000_000_000) }
    private func poll() async {
        while running && !Task.isCancelled {
            do {
                let value = try await webView.evaluateJavaScript("""
                (async () => { const v=document.querySelector('video'); if(!v) return 'missing';
                if(v.paused && !v.ended) { try { await v.play(); } catch (_) {} }
                if(\(fast ? "true" : "false") ? v.currentTime>=240 || v.ended : v.ended || (Number.isFinite(v.duration) && v.duration>0 && v.currentTime>=v.duration-2)) { v.pause(); return 'done'; }
                return v.paused ? 'paused' : 'playing'; })()
                """) as? String
                guard running, !Task.isCancelled else { return }
                if value == "done" {
                    message = "در حال رفتن به جلسهٔ بعدی…"; await pause(2)
                    guard running, !Task.isCancelled else { return }
                    let clicked = try await webView.evaluateJavaScript("""
                    (() => { for(const e of document.querySelectorAll('a,button')) if((e.innerText||'').includes('جلسه بعدی')) { e.click(); return true; } return false; })()
                    """) as? Bool ?? false
                    guard running, !Task.isCancelled else { return }
                    if !clicked { stop("دکمهٔ جلسهٔ بعدی پیدا نشد."); return }
                    message = "در حال بارگذاری جلسهٔ بعدی…"; await pause(4)
                } else {
                    message = value == "missing" ? "ابتدا صفحهٔ ویدیو را باز کنید." : value == "paused" ? "ویدیو را پخش کنید." : "در حال پخش ویدیو"
                    await pause(1)
                }
            } catch { message = "در انتظار باز شدن صفحهٔ ویدیو…"; await pause(3) }
        }
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, url.scheme == "https", url.port == nil,
              url.user == nil, url.password == nil,
              ["isfahanahkamtejarat.ir", "www.isfahanahkamtejarat.ir"].contains(url.host?.lowercased() ?? "") else {
            decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }
}
