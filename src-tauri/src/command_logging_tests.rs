// Captures the crate's own log records so the command logging contract
// (AC-012, AC-013) is asserted on observable output. Only records whose target
// is this crate are kept, so third-party crates (hyper, reqwest) never mix in.
// Tests run in parallel against one global logger, so every assertion filters
// on a marker unique to its test (a temp dir name, a request id, a URL path).

use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use log::{Level, LevelFilter, Log, Metadata, Record};
use tokio_util::sync::CancellationToken;
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

use super::{
    cancel_http_request, read_workspace, send_http_request, send_via_reqwest, HttpRequestPayload,
    CANCEL_SENTINEL,
};

struct CaptureLogger;

static RECORDS: Mutex<Vec<(Level, String)>> = Mutex::new(Vec::new());
static LOGGER: CaptureLogger = CaptureLogger;

impl Log for CaptureLogger {
    fn enabled(&self, metadata: &Metadata) -> bool {
        metadata.target().starts_with("purerequest_lib")
    }

    fn log(&self, record: &Record) {
        if self.enabled(record.metadata()) {
            RECORDS
                .lock()
                .unwrap()
                .push((record.level(), record.args().to_string()));
        }
    }

    fn flush(&self) {}
}

pub(crate) fn capture() {
    static INSTALLED: OnceLock<()> = OnceLock::new();
    INSTALLED.get_or_init(|| {
        let _ = log::set_logger(&LOGGER);
        log::set_max_level(LevelFilter::Trace);
    });
}

pub(crate) fn records() -> Vec<(Level, String)> {
    RECORDS.lock().unwrap().clone()
}

pub(crate) fn unique(label: &str) -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    format!("purerequest-{label}-{}-{nanos}", std::process::id())
}

fn request_to(url: &str, request_id: &str) -> HttpRequestPayload {
    HttpRequestPayload {
        method: "GET".to_string(),
        url: url.to_string(),
        headers: vec![],
        body: None,
        timeout_ms: 5000,
        http_version: "auto".to_string(),
        request_id: request_id.to_string(),
    }
}

// TC-028, AC-012 - side-effect-contract: a read logs the root path and the file count.
#[tokio::test]
async fn should_log_the_root_path_and_files_2_if_read_workspace_reads_two_managed_files() {
    capture();
    let name = unique("read-ok");
    let root = std::env::temp_dir().join(&name);
    std::fs::create_dir_all(&root).unwrap();
    std::fs::write(
        root.join("purerequest.workspace.json"),
        "{\"schemaVersion\":1}",
    )
    .unwrap();
    std::fs::write(root.join("a.req.json"), "{}").unwrap();

    let result = read_workspace(root.to_string_lossy().to_string()).await;
    let _ = std::fs::remove_dir_all(&root);

    assert_eq!(result.expect("read should succeed").len(), 2);
    assert!(
        records().iter().any(|(level, message)| *level == Level::Info
            && message.starts_with("[workspace]")
            && message.contains(&name)
            && message.contains("files=2")),
        "expected an info [workspace] line with the root path and files=2, got {:?}",
        records()
    );
}

// TC-029, AC-012 - side-effect-contract: a failed read logs the OS reason at error.
#[tokio::test]
async fn should_log_the_os_reason_at_error_if_read_workspace_is_given_a_missing_dir() {
    capture();
    let root = std::env::temp_dir().join(unique("read-missing"));

    let reason = read_workspace(root.to_string_lossy().to_string())
        .await
        .expect_err("a missing dir must be an Err");

    assert!(
        records().iter().any(|(level, message)| *level == Level::Error
            && message.starts_with("[workspace]")
            && message.contains(&reason)),
        "expected an error [workspace] line containing {reason:?}, got {:?}",
        records()
    );
}

// TC-030, AC-012 - side-effect-contract: a transport failure logs at error with the reason.
#[tokio::test]
async fn should_log_an_http_error_with_the_reason_if_the_send_target_is_unreachable() {
    capture();
    let port = {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        listener.local_addr().unwrap().port()
    };
    let request_id = unique("unreachable");
    let url = format!("http://127.0.0.1:{port}/{request_id}");

    let reason = send_http_request(request_to(&url, &request_id))
        .await
        .expect_err("an unreachable port must be an Err");

    assert!(
        records().iter().any(|(level, message)| *level == Level::Error
            && message.starts_with("[http]")
            && message.contains(&reason)),
        "expected an error [http] line containing {reason:?}, got {:?}",
        records()
    );
}

// TC-030, TC-016, AC-012 - side-effect-contract: a user cancel logs at info, never at error.
#[tokio::test]
async fn should_log_the_cancel_at_info_and_no_error_if_a_send_is_cancelled() {
    capture();
    let server = MockServer::start().await;
    let request_id = unique("cancel");
    Mock::given(method("GET"))
        .and(path(format!("/{request_id}")))
        .respond_with(ResponseTemplate::new(200).set_delay(Duration::from_secs(30)))
        .mount(&server)
        .await;
    let url = format!("{}/{request_id}", server.uri());

    let send = tokio::spawn(send_http_request(request_to(&url, &request_id)));
    tokio::time::sleep(Duration::from_millis(50)).await;
    cancel_http_request(request_id.clone()).await;
    let result = send.await.expect("the send task should not panic");

    assert_eq!(result.err().as_deref(), Some(CANCEL_SENTINEL));
    let captured = records();
    assert!(
        captured.iter().any(|(level, message)| *level == Level::Info
            && message.starts_with("[http] cancel")
            && message.contains(&request_id)),
        "expected an info [http] cancel line for {request_id}, got {captured:?}"
    );
    assert!(
        !captured.iter().any(|(level, message)| *level == Level::Error
            && (message.contains(&request_id) || message.contains(CANCEL_SENTINEL))),
        "a cancelled send must log no error line, got {captured:?}"
    );
}

// TC-031, AC-012, AC-013 - side-effect-contract: the default (tap) path logs [http] send and recv lines.
#[tokio::test]
async fn should_log_http_send_and_recv_lines_with_method_url_status_and_ms_on_the_tap_path() {
    capture();
    let server = MockServer::start().await;
    let marker = unique("tap");
    Mock::given(method("GET"))
        .and(path(format!("/{marker}")))
        .respond_with(ResponseTemplate::new(200).set_body_string("ok"))
        .mount(&server)
        .await;
    let url = format!("{}/{marker}", server.uri());

    let response = send_http_request(request_to(&url, &marker))
        .await
        .expect("send should succeed");

    assert_eq!(response.status, 200);
    let captured = records();
    assert!(
        captured.iter().any(|(level, message)| *level == Level::Info
            && message.starts_with("[http] send")
            && message.contains("GET")
            && message.contains(&marker)),
        "expected an info [http] send line, got {captured:?}"
    );
    assert!(
        captured.iter().any(|(level, message)| *level == Level::Info
            && message.starts_with("[http] recv")
            && message.contains(&marker)
            && message.contains("200")
            && message.contains("ms")),
        "expected an info [http] recv line, got {captured:?}"
    );
}

// TC-031, AC-012, AC-013 - side-effect-contract: the legacy reqwest path logs an [http] recv line.
#[tokio::test]
async fn should_log_an_http_recv_line_with_status_and_ms_on_the_reqwest_path() {
    capture();
    let server = MockServer::start().await;
    let marker = unique("reqwest");
    Mock::given(method("GET"))
        .and(path(format!("/{marker}")))
        .respond_with(ResponseTemplate::new(200).set_body_string("ok"))
        .mount(&server)
        .await;
    let url = format!("{}/{marker}", server.uri());

    let response = send_via_reqwest(request_to(&url, &marker), CancellationToken::new())
        .await
        .expect("reqwest send should succeed");

    assert_eq!(response.status, 200);
    let captured = records();
    assert!(
        captured.iter().any(|(level, message)| *level == Level::Info
            && message.starts_with("[http] recv")
            && message.contains(&marker)
            && message.contains("200")
            && message.contains("ms")),
        "expected an info [http] recv line, got {captured:?}"
    );
}
