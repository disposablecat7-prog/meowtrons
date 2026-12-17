use meowtron_native::{aggregate_jsonl_logs, render_tray_badge_rgba};
use std::env;
use std::io::{self, Write};
use std::path::Path;

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        eprintln!("Usage: meowtron-helper <aggregate|badge> [args...]");
        std::process::exit(1);
    }

    match args[1].as_str() {
        "aggregate" => {
            if args.len() < 5 {
                eprintln!("Usage: meowtron-helper aggregate <log_dir> <account_id|all> <now_ms>");
                std::process::exit(1);
            }
            let log_dir = Path::new(&args[2]);
            let account = args[3].as_str();
            let now_ms: i64 = args[4].parse().unwrap_or(0);
            let report = aggregate_jsonl_logs(log_dir, Some(account), now_ms);
            if let Ok(json) = serde_json::to_string(&report) {
                println!("{}", json);
            }
        }
        "badge" => {
            let letter = args
                .get(2)
                .and_then(|s| s.chars().next())
                .unwrap_or('M');
            let color = args.get(3).map(|s| s.as_str()).unwrap_or("#2DD4BF");
            let rgba = render_tray_badge_rgba(letter, color);
            let mut stdout = io::stdout().lock();
            let _ = stdout.write_all(&rgba);
        }
        _ => {
            eprintln!("Unknown subcommand: {}", args[1]);
            std::process::exit(1);
        }
    }
}
