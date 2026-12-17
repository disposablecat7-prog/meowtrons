use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TokenRecord {
    pub account_id: String,
    pub timestamp_ms: i64,
    pub model: String,
    pub input_tokens: u64,
    pub output_tokens: u64,
    pub cache_write_tokens: u64,
    pub cache_read_tokens: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BucketStats {
    pub total_tokens: u64,
    pub input_tokens: u64,
    pub output_tokens: u64,
    pub cache_write_tokens: u64,
    pub cache_read_tokens: u64,
    pub api_cost_usd: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HeatmapCell {
    pub day_index: usize, // 0..6 (oldest to today)
    pub hour: usize,      // 0..23
    pub tokens: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelBreakdown {
    pub model: String,
    pub total_tokens: u64,
    pub input_tokens: u64,
    pub output_tokens: u64,
    pub cache_write_tokens: u64,
    pub cache_read_tokens: u64,
    pub api_cost_usd: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AggregatedUsageReport {
    pub today: BucketStats,
    pub last_7_days: BucketStats,
    pub current_5h_block: BucketStats,
    pub heatmap: Vec<HeatmapCell>,
    pub daily_totals: Vec<u64>,
    pub by_model: Vec<ModelBreakdown>,
}

fn pricing_per_million(model: &str) -> (f64, f64, f64, f64) {
    let lower = model.to_lowercase();
    if lower.contains("opus") {
        (15.0, 75.0, 18.75, 1.50)
    } else if lower.contains("haiku") {
        (0.80, 4.0, 1.00, 0.08)
    } else {
        // Sonnet default
        (3.0, 15.0, 3.75, 0.30)
    }
}

fn compute_cost(rec: &TokenRecord) -> f64 {
    let (in_p, out_p, cw_p, cr_p) = pricing_per_million(&rec.model);
    (rec.input_tokens as f64 * in_p
        + rec.output_tokens as f64 * out_p
        + rec.cache_write_tokens as f64 * cw_p
        + rec.cache_read_tokens as f64 * cr_p)
        / 1_000_000.0
}

fn add_to_bucket(bucket: &mut BucketStats, rec: &TokenRecord) {
    let tot = rec.input_tokens + rec.output_tokens + rec.cache_write_tokens + rec.cache_read_tokens;
    bucket.total_tokens += tot;
    bucket.input_tokens += rec.input_tokens;
    bucket.output_tokens += rec.output_tokens;
    bucket.cache_write_tokens += rec.cache_write_tokens;
    bucket.cache_read_tokens += rec.cache_read_tokens;
    bucket.api_cost_usd += compute_cost(rec);
}

pub fn aggregate_jsonl_logs(
    log_dir: &Path,
    account_filter: Option<&str>,
    now_ms: i64,
) -> AggregatedUsageReport {
    let ms_per_hour: i64 = 3_600_000;
    let ms_per_day: i64 = 86_400_000;
    let start_5h = now_ms - (5 * ms_per_hour);
    let start_today = now_ms - (now_ms.rem_euclid(ms_per_day));
    let start_7d = start_today - (6 * ms_per_day);

    let mut today = BucketStats::default();
    let mut last_7_days = BucketStats::default();
    let mut current_5h_block = BucketStats::default();
    let mut grid = [[0u64; 24]; 7];
    let mut daily_totals = vec![0u64; 7];
    let mut model_map: HashMap<String, ModelBreakdown> = HashMap::new();

    if let Ok(entries) = fs::read_dir(log_dir) {
        for entry in entries.flatten() {
            let path: PathBuf = entry.path();
            if path.extension().and_then(|s| s.to_str()) != Some("jsonl") {
                continue;
            }
            if let Ok(file) = File::open(&path) {
                let reader = BufReader::new(file);
                for line in reader.lines().map_while(Result::ok) {
                    let trimmed = line.trim();
                    if trimmed.is_empty() {
                        continue;
                    }
                    if let Ok(rec) = serde_json::from_str::<TokenRecord>(trimmed) {
                        if let Some(filter_id) = account_filter {
                            if filter_id != "all" && rec.account_id != filter_id {
                                continue;
                            }
                        }
                        let tot = rec.input_tokens
                            + rec.output_tokens
                            + rec.cache_write_tokens
                            + rec.cache_read_tokens;

                        if rec.timestamp_ms >= start_5h && rec.timestamp_ms <= now_ms {
                            add_to_bucket(&mut current_5h_block, &rec);
                        }
                        if rec.timestamp_ms >= start_today && rec.timestamp_ms <= now_ms {
                            add_to_bucket(&mut today, &rec);
                        }
                        if rec.timestamp_ms >= start_7d && rec.timestamp_ms <= now_ms {
                            add_to_bucket(&mut last_7_days, &rec);
                            let day_offset = ((rec.timestamp_ms - start_7d) / ms_per_day) as usize;
                            let hour_offset =
                                ((rec.timestamp_ms.rem_euclid(ms_per_day)) / ms_per_hour) as usize;
                            if day_offset < 7 && hour_offset < 24 {
                                grid[day_offset][hour_offset] += tot;
                                daily_totals[day_offset] += tot;
                            }

                            let entry_m = model_map.entry(rec.model.clone()).or_insert_with(|| {
                                ModelBreakdown {
                                    model: rec.model.clone(),
                                    total_tokens: 0,
                                    input_tokens: 0,
                                    output_tokens: 0,
                                    cache_write_tokens: 0,
                                    cache_read_tokens: 0,
                                    api_cost_usd: 0.0,
                                }
                            });
                            entry_m.total_tokens += tot;
                            entry_m.input_tokens += rec.input_tokens;
                            entry_m.output_tokens += rec.output_tokens;
                            entry_m.cache_write_tokens += rec.cache_write_tokens;
                            entry_m.cache_read_tokens += rec.cache_read_tokens;
                            entry_m.api_cost_usd += compute_cost(&rec);
                        }
                    }
                }
            }
        }
    }

    let mut heatmap = Vec::with_capacity(7 * 24);
    for (d, row) in grid.iter().enumerate() {
        for (h, &tokens) in row.iter().enumerate() {
            heatmap.push(HeatmapCell {
                day_index: d,
                hour: h,
                tokens,
            });
        }
    }

    let mut by_model: Vec<ModelBreakdown> = model_map.into_values().collect();
    by_model.sort_by(|a, b| b.total_tokens.cmp(&a.total_tokens));

    AggregatedUsageReport {
        today,
        last_7_days,
        current_5h_block,
        heatmap,
        daily_totals,
        by_model,
    }
}

/// Generates a crisp 32x32 RGBA rounded badge buffer with an uppercase glyph for Windows Tray Icons.
pub fn render_tray_badge_rgba(letter: char, hex_color: &str) -> Vec<u8> {
    let size: usize = 32;
    let mut buf = vec![0u8; size * size * 4];
    let (r, g, b) = parse_hex_rgb(hex_color);
    let ch = letter.to_ascii_uppercase();
    let bitmap = glyph_5x7(ch);

    for y in 0..size {
        for x in 0..size {
            let idx = (y * size + x) * 4;
            let dx = if x < 6 {
                6.0 - x as f32
            } else if x >= size - 6 {
                x as f32 - (size - 7) as f32
            } else {
                0.0
            };
            let dy = if y < 6 {
                6.0 - y as f32
            } else if y >= size - 6 {
                y as f32 - (size - 7) as f32
            } else {
                0.0
            };
            let dist = (dx * dx + dy * dy).sqrt();
            if dist <= 6.2 {
                let alpha = if dist > 5.2 {
                    ((6.2 - dist) * 255.0).clamp(0.0, 255.0) as u8
                } else {
                    255
                };
                // Subtle top highlight & dark border
                let is_border = x == 0 || y == 0 || x == size - 1 || y == size - 1 || dist > 4.6;
                if is_border {
                    buf[idx] = (r as f32 * 0.65) as u8;
                    buf[idx + 1] = (g as f32 * 0.65) as u8;
                    buf[idx + 2] = (b as f32 * 0.65) as u8;
                    buf[idx + 3] = alpha;
                } else {
                    buf[idx] = r;
                    buf[idx + 1] = g;
                    buf[idx + 2] = b;
                    buf[idx + 3] = alpha;
                }

                // Draw centered 5x7 glyph scaled 3x (15x21 pixels centered at x=8..23, y=5..26)
                if (8..23).contains(&x) && (5..26).contains(&y) {
                    let gx = (x - 8) / 3;
                    let gy = (y - 5) / 3;
                    if gy < 7 && gx < 5 && ((bitmap[gy] >> (4 - gx)) & 1) == 1 {
                        buf[idx] = 255;
                        buf[idx + 1] = 255;
                        buf[idx + 2] = 255;
                        buf[idx + 3] = 255;
                    }
                }
            }
        }
    }
    buf
}

fn parse_hex_rgb(hex: &str) -> (u8, u8, u8) {
    let clean = hex.trim().trim_start_matches('#');
    if clean.len() >= 6 {
        let r = u8::from_str_radix(&clean[0..2], 16).unwrap_or(45);
        let g = u8::from_str_radix(&clean[2..4], 16).unwrap_or(212);
        let b = u8::from_str_radix(&clean[4..6], 16).unwrap_or(191);
        (r, g, b)
    } else {
        (45, 212, 191)
    }
}

fn glyph_5x7(c: char) -> [u8; 7] {
    match c {
        'A' => [0x0E, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11],
        'B' => [0x1E, 0x11, 0x11, 0x1E, 0x11, 0x11, 0x1E],
        'C' => [0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E],
        'D' => [0x1C, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1C],
        'E' => [0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x1F],
        'F' => [0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10],
        'G' => [0x0E, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0F],
        'H' => [0x11, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11],
        'I' => [0x0E, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E],
        'J' => [0x07, 0x02, 0x02, 0x02, 0x12, 0x12, 0x0C],
        'K' => [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
        'L' => [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1F],
        'M' => [0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11],
        'N' => [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
        'O' => [0x0E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E],
        'P' => [0x1E, 0x11, 0x11, 0x1E, 0x10, 0x10, 0x10],
        'Q' => [0x0E, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0D],
        'R' => [0x1E, 0x11, 0x11, 0x1E, 0x14, 0x12, 0x11],
        'S' => [0x0F, 0x10, 0x10, 0x0E, 0x01, 0x01, 0x1E],
        'T' => [0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
        'U' => [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E],
        'V' => [0x11, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04],
        'W' => [0x11, 0x11, 0x11, 0x15, 0x15, 0x1B, 0x11],
        'X' => [0x11, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0x11],
        'Y' => [0x11, 0x11, 0x0A, 0x04, 0x04, 0x04, 0x04],
        'Z' => [0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F],
        '0'..='9' => [0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E],
        _ => [0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11], // Default 'M'
    }
}
