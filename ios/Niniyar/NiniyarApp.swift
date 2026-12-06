import SwiftUI
import WebKit

@main
struct NiniyarApp: App {
    var body: some Scene { WindowGroup { NiniyarView() } }
}

struct NiniyarView: View {
    @StateObject private var browser = NiniyarBrowser()
    var body: some View {
        Browser(webView: browser.webView).ignoresSafeArea(edges: .bottom)
    }
}

final class NiniyarBrowser: NSObject, ObservableObject, WKUIDelegate, WKNavigationDelegate {
    let webView: WKWebView
    override init() {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        webView.uiDelegate = self
        webView.navigationDelegate = self
        if let index = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web") {
            webView.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
        }
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = navigationAction.request.url
        if url?.isFileURL == true || url?.scheme == "about" { decisionHandler(.allow) }
        else { decisionHandler(.cancel) }
    }
}
