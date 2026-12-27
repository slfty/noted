#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if std::env::args().nth(1).as_deref() == Some("mcp") {
        if let Err(e) = noted_lib::mcp::run() {
            eprintln!("{e}");
            std::process::exit(1);
        }
        return;
    }
    noted_lib::run();
}
