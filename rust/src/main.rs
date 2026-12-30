use rust_embed::RustEmbed;
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    env, fs,
    path::PathBuf,
    process::Command,
    sync::Arc,
    time::{Duration, Instant},
};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoop},
    window::WindowBuilder,
};
use tokio::sync::RwLock;
use wry::{
    http::{header, Request, Response, StatusCode},
    WebContext, WebViewBuilder,
};

#[derive(RustEmbed)]
#[folder = "../dist"]
struct Assets;

const SEARCH_TTL: Duration = Duration::from_secs(15 * 60);
const DETAIL_TTL: Duration = Duration::from_secs(60 * 60);
const SIMILAR_TTL: Duration = Duration::from_secs(6 * 60 * 60);

const FEATURED_QUERIES: [&str; 6] = [
    "tt1375666",  // Inception
    "tt15239678", // Dune: Part Two
    "tt11280740", // Severance
    "tt0903747",  // Breaking Bad
    "tt6751668",  // Parasite
    "tt14452776", // The Bear
];

#[derive(Clone)]
struct AppState {
    client: reqwest::Client,
    search_cache: Arc<RwLock<HashMap<String, CacheEntry<Vec<ImdbSearchResult>>>>>,
    detail_cache: Arc<RwLock<HashMap<String, CacheEntry<ImdbTitleDetails>>>>,
    similar_cache: Arc<RwLock<HashMap<String, CacheEntry<Vec<ImdbSearchResult>>>>>,
}

#[derive(Clone)]
struct CacheEntry<T> {
    value: T,
    expires_at: Instant,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImdbSearchResult {
    imdb_id: String,
    title: String,
    media_type: String,
    format_label: String,
    year: Option<i64>,
    year_range: String,
    cast: String,
    imdb_rank: Option<i64>,
    poster_url: Option<String>,
    imdb_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SeriesEpisode {
    key: String,
    season_number: u32,
    episode_number: u32,
    title: String,
    airdate: Option<String>,
    runtime_minutes: Option<u32>,
    rating: Option<f64>,
    summary: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SeriesSeason {
    season_number: u32,
    name: Option<String>,
    summary: Option<String>,
    poster_url: Option<String>,
    network_or_channel: Option<String>,
    episode_count: usize,
    premiere_date: Option<String>,
    end_date: Option<String>,
    episodes: Vec<SeriesEpisode>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImdbTitleDetails {
    #[serde(flatten)]
    base: ImdbSearchResult,
    director: Option<String>,
    genres: Vec<String>,
    runtime_minutes: Option<u32>,
    plot: Option<String>,
    external_rating: Option<f64>,
    network_or_studio: Option<String>,
    series_status: Option<String>,
    total_seasons: Option<usize>,
    total_episodes: Option<usize>,
    seasons: Vec<SeriesSeason>,
}

#[derive(Debug, Deserialize)]
struct ImdbSuggestionResponse {
    d: Option<Vec<ImdbSuggestionItem>>,
}

#[derive(Debug, Deserialize)]
struct ImdbSuggestionItem {
    id: Option<String>,
    l: Option<String>,
    q: Option<String>,
    qid: Option<String>,
    rank: Option<i64>,
    s: Option<String>,
    y: Option<i64>,
    yr: Option<String>,
    i: Option<ImdbSuggestionImage>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImdbSuggestionImage {
    image_url: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TvMazeShowResponse {
    id: Option<u64>,
    genres: Option<Vec<String>>,
    average_runtime: Option<u32>,
    runtime: Option<u32>,
    summary: Option<String>,
    status: Option<String>,
    rating: Option<TvMazeRating>,
    network: Option<TvMazeNamed>,
    web_channel: Option<TvMazeNamed>,
}

#[derive(Debug, Deserialize)]
struct TvMazeShowFullResponse {
    #[serde(rename = "_embedded")]
    embedded: Option<TvMazeEmbedded>,
}

#[derive(Debug, Deserialize)]
struct TvMazeEmbedded {
    seasons: Option<Vec<TvMazeSeasonRaw>>,
    episodes: Option<Vec<TvMazeEpisodeRaw>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TvMazeSeasonRaw {
    number: Option<u32>,
    name: Option<String>,
    episode_order: Option<usize>,
    premiere_date: Option<String>,
    end_date: Option<String>,
    summary: Option<String>,
    image: Option<TvMazeImage>,
    network: Option<TvMazeNamed>,
    web_channel: Option<TvMazeNamed>,
}

#[derive(Debug, Deserialize)]
struct TvMazeEpisodeRaw {
    season: Option<u32>,
    number: Option<u32>,
    name: Option<String>,
    airdate: Option<String>,
    runtime: Option<u32>,
    rating: Option<TvMazeRating>,
    summary: Option<String>,
}

#[derive(Debug, Deserialize)]
struct TvMazeImage {
    medium: Option<String>,
    original: Option<String>,
}

#[derive(Debug, Deserialize)]
struct TvMazeRating {
    average: Option<f64>,
}

#[derive(Debug, Deserialize)]
struct TvMazeNamed {
    name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct WikidataSparqlResponse {
    results: Option<WikidataResults>,
}

#[derive(Debug, Deserialize)]
struct WikidataResults {
    bindings: Option<Vec<WikidataBinding>>,
}

#[derive(Debug, Deserialize)]
struct WikidataBinding {
    duration: Option<WikidataValue>,
    genres: Option<WikidataValue>,
    director: Option<WikidataValue>,
    article: Option<WikidataValue>,
}

#[derive(Debug, Deserialize)]
struct WikidataValue {
    value: Option<String>,
}

#[derive(Debug, Deserialize)]
struct WikiSummaryResponse {
    extract: Option<String>,
}

struct TvMazeDetails {
    genres: Vec<String>,
    runtime_minutes: Option<u32>,
    plot: Option<String>,
    external_rating: Option<f64>,
    network_or_studio: Option<String>,
    series_status: Option<String>,
    total_seasons: Option<usize>,
    total_episodes: Option<usize>,
    seasons: Vec<SeriesSeason>,
}

struct WikidataDetails {
    runtime_minutes: Option<u32>,
    genres: Vec<String>,
    director: Option<String>,
    plot: Option<String>,
}

fn percent_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for byte in input.as_bytes() {
        match *byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*byte as char);
            }
            _ => {
                out.push('%');
                out.push(
                    char::from_digit((byte >> 4) as u32, 16)
                        .unwrap()
                        .to_ascii_uppercase(),
                );
                out.push(
                    char::from_digit((byte & 0x0f) as u32, 16)
                        .unwrap()
                        .to_ascii_uppercase(),
                );
            }
        }
    }
    out
}

fn percent_decode(input: &str) -> String {
    let mut bytes = Vec::with_capacity(input.len());
    let raw = input.as_bytes();
    let mut i = 0;
    while i < raw.len() {
        match raw[i] {
            b'+' => {
                bytes.push(b' ');
                i += 1;
            }
            b'%' if i + 2 < raw.len() => {
                if let (Some(hi), Some(lo)) = (
                    (raw[i + 1] as char).to_digit(16),
                    (raw[i + 2] as char).to_digit(16),
                ) {
                    bytes.push(((hi << 4) | lo) as u8);
                    i += 3;
                    continue;
                }
                bytes.push(raw[i]);
                i += 1;
            }
            b => {
                bytes.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&bytes).into_owned()
}

fn parse_query_params(query: Option<&str>) -> HashMap<String, String> {
    let mut params = HashMap::new();
    let Some(raw) = query else {
        return params;
    };
    for pair in raw.split('&') {
        if pair.is_empty() {
            continue;
        }
        let mut parts = pair.splitn(2, '=');
        let key = percent_decode(parts.next().unwrap_or_default());
        let val = percent_decode(parts.next().unwrap_or_default());
        params.insert(key, val);
    }
    params
}

fn is_valid_imdb_id(id: &str) -> bool {
    if !id.starts_with("tt") {
        return false;
    }
    let digits = &id[2..];
    (5..=12).contains(&digits.len()) && digits.bytes().all(|b| b.is_ascii_digit())
}

fn is_allowed_qid(qid: &str) -> bool {
    matches!(
        qid,
        "movie" | "tvSeries" | "tvMiniSeries" | "tvMovie" | "tvSpecial" | "short" | "video"
    )
}

fn is_series_qid(qid: &str) -> bool {
    matches!(qid, "tvSeries" | "tvMiniSeries")
}

fn title_case_words(raw: &str) -> String {
    raw.split_whitespace()
        .map(|word| {
            let mut chars = word.chars();
            match chars.next() {
                Some(first) => {
                    let mut s = first.to_uppercase().collect::<String>();
                    s.push_str(chars.as_str());
                    s
                }
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn get_format_label(qid: Option<&str>, q: Option<&str>) -> String {
    match qid {
        Some("movie") => "Feature Film".to_string(),
        Some("tvSeries") => "TV Series".to_string(),
        Some("tvMiniSeries") => "Mini-Series".to_string(),
        Some("tvMovie") => "TV Movie".to_string(),
        Some("tvSpecial") => "TV Special".to_string(),
        Some("short") => "Short Film".to_string(),
        _ => q
            .map(title_case_words)
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Title".to_string()),
    }
}

fn resize_amazon_poster(url: Option<&str>) -> Option<String> {
    let raw = url?;
    if !raw.starts_with("https://") {
        return None;
    }

    let resized = if let Some(v1_idx) = raw.find("._V1_") {
        let path_part = raw.split('?').next().unwrap_or(raw);
        let lower = path_part.to_ascii_lowercase();
        let ext = if lower.ends_with(".png") {
            "png"
        } else if lower.ends_with(".jpeg") {
            "jpeg"
        } else if lower.ends_with(".jpg") {
            "jpg"
        } else {
            ""
        };
        if ext.is_empty() {
            raw.to_string()
        } else {
            format!("{}._V1_UX500_.{}", &raw[..v1_idx], ext)
        }
    } else {
        raw.to_string()
    };

    Some(format!("/api/imdb/poster?url={}", percent_encode(&resized)))
}

fn proxy_season_poster(url: Option<&str>) -> Option<String> {
    let raw = url?;
    if !raw.starts_with("https://static.tvmaze.com/uploads/images/") {
        return None;
    }
    Some(format!("/api/imdb/poster?url={}", percent_encode(raw)))
}

fn strip_html(html: &str) -> String {
    let mut stripped = String::with_capacity(html.len());
    let mut in_tag = false;
    for ch in html.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => {
                in_tag = false;
                stripped.push(' ');
            }
            _ if !in_tag => stripped.push(ch),
            _ => {}
        }
    }

    let decoded = stripped
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&#39;", "'")
        .replace("&#039;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&hellip;", "...")
        .replace("&nbsp;", " ")
        .replace("&amp;", "&");

    decoded.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn map_suggestion_to_result(item: ImdbSuggestionItem) -> Option<ImdbSearchResult> {
    let imdb_id = item.id.filter(|id| id.starts_with("tt"))?;
    let title = item.l?;
    if let Some(ref qid) = item.qid {
        if !is_allowed_qid(qid) {
            return None;
        }
    }

    let is_series = match item.qid.as_deref() {
        Some(qid) => is_series_qid(qid),
        None => item.yr.as_deref().map_or(false, |yr| !yr.is_empty()),
    };

    let year_range = if let Some(ref yr) = item.yr {
        yr.replace('-', "–")
    } else if let Some(y) = item.y {
        y.to_string()
    } else {
        String::new()
    };

    let format_label = get_format_label(item.qid.as_deref(), item.q.as_deref());
    let poster_url = resize_amazon_poster(item.i.and_then(|img| img.image_url).as_deref());
    let imdb_url = format!("https://www.imdb.com/title/{}/", imdb_id);

    Some(ImdbSearchResult {
        imdb_id,
        title,
        media_type: if is_series {
            "series".to_string()
        } else {
            "movie".to_string()
        },
        format_label,
        year: item.y,
        year_range,
        cast: item.s.unwrap_or_default(),
        imdb_rank: item.rank,
        poster_url,
        imdb_url,
    })
}

fn build_imdb_slug(query: &str) -> (char, String) {
    let trimmed = query.trim().to_lowercase();
    let without_apos = trimmed.replace(['\'', '’'], "");
    let cleaned: String = without_apos
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c.is_ascii_whitespace() || c == '_' || c == '-' {
                c
            } else {
                ' '
            }
        })
        .collect();
    let normalized = cleaned.split_whitespace().collect::<Vec<_>>().join("_");
    let slug = if normalized.is_empty() {
        percent_encode(&trimmed)
    } else {
        normalized
    };

    let first_char = slug
        .chars()
        .next()
        .filter(|c| c.is_ascii_alphanumeric())
        .unwrap_or('x');

    (first_char, slug)
}

async fn fetch_imdb_suggestions(
    state: &AppState,
    query: &str,
) -> Result<Vec<ImdbSearchResult>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }

    let cache_key = trimmed.to_lowercase();
    {
        let cache = state.search_cache.read().await;
        if let Some(entry) = cache.get(&cache_key) {
            if entry.expires_at > Instant::now() {
                return Ok(entry.value.clone());
            }
        }
    }

    let (first_char, slug) = build_imdb_slug(trimmed);
    let url = format!(
        "https://v3.sg.media-imdb.com/suggestion/{}/{}.json",
        first_char,
        percent_encode(&slug)
    );

    let res = state
        .client
        .get(&url)
        .header("User-Agent", "Mozilla/5.0 (compatible; CineTrackr/1.0)")
        .header("Accept", "application/json")
        .timeout(Duration::from_secs(6))
        .send()
        .await
        .map_err(|e| format!("IMDb suggestion request failed: {}", e))?;

    if !res.status().is_success() {
        return Err(format!("IMDb suggestion API returned {}", res.status()));
    }

    let payload: ImdbSuggestionResponse = res
        .json()
        .await
        .map_err(|e| format!("Failed to parse IMDb response: {}", e))?;

    let results: Vec<ImdbSearchResult> = payload
        .d
        .unwrap_or_default()
        .into_iter()
        .filter_map(map_suggestion_to_result)
        .collect();

    {
        let mut cache = state.search_cache.write().await;
        cache.insert(
            cache_key,
            CacheEntry {
                value: results.clone(),
                expires_at: Instant::now() + SEARCH_TTL,
            },
        );
    }

    Ok(results)
}

async fn fetch_tvmaze_details(client: &reqwest::Client, imdb_id: &str) -> Option<TvMazeDetails> {
    let lookup_url = format!("https://api.tvmaze.com/lookup/shows?imdb={}", imdb_id);
    let res = client
        .get(&lookup_url)
        .timeout(Duration::from_secs(5))
        .send()
        .await
        .ok()?;
    if !res.status().is_success() {
        return None;
    }

    let show: TvMazeShowResponse = res.json().await.ok()?;
    let show_network = show
        .network
        .and_then(|n| n.name)
        .or_else(|| show.web_channel.and_then(|w| w.name));

    let mut seasons: Vec<SeriesSeason> = Vec::new();
    let mut total_seasons: Option<usize> = None;
    let mut total_episodes: Option<usize> = None;

    if let Some(show_id) = show.id {
        let full_url = format!(
            "https://api.tvmaze.com/shows/{}?embed[]=seasons&embed[]=episodes",
            show_id
        );
        if let Ok(full_res) = client
            .get(&full_url)
            .timeout(Duration::from_secs(6))
            .send()
            .await
        {
            if full_res.status().is_success() {
                if let Ok(full_json) = full_res.json::<TvMazeShowFullResponse>().await {
                    if let Some(embedded) = full_json.embedded {
                        let mut season_map: HashMap<u32, SeriesSeason> = HashMap::new();

                        for s in embedded.seasons.unwrap_or_default() {
                            let Some(num) = s.number.filter(|&n| n >= 1) else {
                                continue;
                            };
                            let raw_img = s.image.and_then(|img| img.medium.or(img.original));
                            let network_or_channel = s
                                .network
                                .and_then(|n| n.name)
                                .or_else(|| s.web_channel.and_then(|w| w.name))
                                .or_else(|| show_network.clone());

                            season_map.insert(
                                num,
                                SeriesSeason {
                                    season_number: num,
                                    name: s.name.map(|n| n.trim().to_string()).filter(|n| !n.is_empty()),
                                    summary: s.summary.map(|txt| strip_html(&txt)).filter(|t| !t.is_empty()),
                                    poster_url: proxy_season_poster(raw_img.as_deref()),
                                    network_or_channel,
                                    episode_count: s.episode_order.unwrap_or(0),
                                    premiere_date: s.premiere_date.filter(|d| !d.is_empty()),
                                    end_date: s.end_date.filter(|d| !d.is_empty()),
                                    episodes: Vec::new(),
                                },
                            );
                        }

                        for ep in embedded.episodes.unwrap_or_default() {
                            let Some(season_num) = ep.season.filter(|&n| n >= 1) else {
                                continue;
                            };
                            let Some(ep_num) = ep.number.filter(|&n| n >= 1) else {
                                continue;
                            };

                            let target = season_map.entry(season_num).or_insert_with(|| SeriesSeason {
                                season_number: season_num,
                                name: None,
                                summary: None,
                                poster_url: None,
                                network_or_channel: show_network.clone(),
                                episode_count: 0,
                                premiere_date: None,
                                end_date: None,
                                episodes: Vec::new(),
                            });

                            target.episodes.push(SeriesEpisode {
                                key: format!("S{}E{}", season_num, ep_num),
                                season_number: season_num,
                                episode_number: ep_num,
                                title: ep
                                    .name
                                    .map(|n| n.trim().to_string())
                                    .filter(|n| !n.is_empty())
                                    .unwrap_or_else(|| format!("Episode {}", ep_num)),
                                airdate: ep.airdate.filter(|d| !d.is_empty()),
                                runtime_minutes: ep.runtime,
                                rating: ep.rating.and_then(|r| r.average),
                                summary: ep.summary.map(|txt| strip_html(&txt)).filter(|t| !t.is_empty()),
                            });
                        }

                        let mut sorted_seasons: Vec<SeriesSeason> = season_map
                            .into_values()
                            .map(|mut s| {
                                s.episodes.sort_by_key(|e| e.episode_number);
                                let first_ep_date = s.episodes.iter().find_map(|e| e.airdate.clone());
                                let last_ep_date = s.episodes.iter().rev().find_map(|e| e.airdate.clone());
                                if s.premiere_date.is_none() {
                                    s.premiere_date = first_ep_date;
                                }
                                if s.end_date.is_none() {
                                    s.end_date = last_ep_date;
                                }
                                if !s.episodes.is_empty() {
                                    s.episode_count = s.episodes.len();
                                }
                                s
                            })
                            .filter(|s| !s.episodes.is_empty() || s.episode_count > 0)
                            .collect();

                        sorted_seasons.sort_by_key(|s| s.season_number);

                        if !sorted_seasons.is_empty() {
                            total_seasons = Some(sorted_seasons.len());
                            let counted: usize = sorted_seasons
                                .iter()
                                .map(|s| {
                                    if !s.episodes.is_empty() {
                                        s.episodes.len()
                                    } else {
                                        s.episode_count
                                    }
                                })
                                .sum();
                            total_episodes = if counted > 0 { Some(counted) } else { None };
                        }

                        seasons = sorted_seasons;
                    }
                }
            }
        }
    }

    Some(TvMazeDetails {
        genres: show.genres.unwrap_or_default().into_iter().take(4).collect(),
        runtime_minutes: show.average_runtime.or(show.runtime),
        plot: show.summary.map(|txt| strip_html(&txt)).filter(|t| !t.is_empty()),
        external_rating: show.rating.and_then(|r| r.average),
        network_or_studio: show_network,
        series_status: show.status,
        total_seasons,
        total_episodes,
        seasons,
    })
}

async fn fetch_wikidata_and_wiki_summary(
    client: &reqwest::Client,
    imdb_id: &str,
) -> Option<WikidataDetails> {
    let sparql = format!(
        r#"SELECT ?duration (GROUP_CONCAT(DISTINCT ?genreLabel; separator="|") AS ?genres) (SAMPLE(?dirLabel) AS ?director) ?article WHERE {{
          ?item wdt:P345 "{id}".
          OPTIONAL {{ ?item wdt:P2047 ?duration. }}
          OPTIONAL {{
            ?item wdt:P136 ?genre.
            ?genre rdfs:label ?genreLabel.
            FILTER(LANG(?genreLabel) = "en")
          }}
          OPTIONAL {{
            ?item wdt:P57 ?dir.
            ?dir rdfs:label ?dirLabel.
            FILTER(LANG(?dirLabel) = "en")
          }}
          OPTIONAL {{
            ?article schema:about ?item;
                     schema:isPartOf <https://en.wikipedia.org/>.
          }}
        }}
        GROUP BY ?duration ?article
        LIMIT 1"#,
        id = imdb_id
    );

    let sparql_url = format!(
        "https://query.wikidata.org/sparql?format=json&query={}",
        percent_encode(&sparql)
    );

    let res = client
        .get(&sparql_url)
        .header("User-Agent", "CineTrackrApp/1.0 (https://localhost)")
        .header("Accept", "application/sparql-results+json")
        .timeout(Duration::from_secs(5))
        .send()
        .await
        .ok()?;
    if !res.status().is_success() {
        return None;
    }

    let json: WikidataSparqlResponse = res.json().await.ok()?;
    let binding = json
        .results
        .and_then(|r| r.bindings)
        .and_then(|mut b| if b.is_empty() { None } else { Some(b.remove(0)) })?;

    let runtime_minutes = binding
        .duration
        .and_then(|v| v.value)
        .and_then(|s| s.parse::<f64>().ok())
        .filter(|n| !n.is_nan() && *n > 0.0)
        .map(|n| n.round() as u32);

    let genres = binding
        .genres
        .and_then(|v| v.value)
        .map(|raw| {
            raw.split('|')
                .map(|g| g.trim().to_string())
                .filter(|g| !g.is_empty())
                .take(4)
                .collect()
        })
        .unwrap_or_default();

    let director = binding
        .director
        .and_then(|v| v.value)
        .map(|d| d.trim().to_string())
        .filter(|d| !d.is_empty());

    let mut plot: Option<String> = None;
    if let Some(article_url) = binding.article.and_then(|v| v.value) {
        if let Some(raw_slug) = article_url.split("/wiki/").nth(1) {
            let slug = raw_slug.split(['#', '?']).next().unwrap_or(raw_slug);
            let wiki_url = format!("https://en.wikipedia.org/api/rest_v1/page/summary/{}", slug);
            if let Ok(wiki_res) = client
                .get(&wiki_url)
                .header("User-Agent", "CineTrackrApp/1.0")
                .timeout(Duration::from_secs(4))
                .send()
                .await
            {
                if wiki_res.status().is_success() {
                    if let Ok(wiki_json) = wiki_res.json::<WikiSummaryResponse>().await {
                        plot = wiki_json.extract.filter(|p| !p.is_empty());
                    }
                }
            }
        }
    }

    Some(WikidataDetails {
        runtime_minutes,
        genres,
        director,
        plot,
    })
}

async fn fetch_imdb_title_details(
    state: &AppState,
    imdb_id: &str,
) -> Result<Option<ImdbTitleDetails>, String> {
    {
        let cache = state.detail_cache.read().await;
        if let Some(entry) = cache.get(imdb_id) {
            if entry.expires_at > Instant::now() {
                return Ok(Some(entry.value.clone()));
            }
        }
    }

    let suggestions = fetch_imdb_suggestions(state, imdb_id).await?;
    let base = suggestions
        .iter()
        .find(|s| s.imdb_id == imdb_id)
        .cloned()
        .or_else(|| suggestions.into_iter().next());

    let Some(base) = base else {
        return Ok(None);
    };

    let (tv_maze, wikidata) = tokio::join!(
        async {
            if base.media_type == "series" {
                fetch_tvmaze_details(&state.client, imdb_id).await
            } else {
                None
            }
        },
        fetch_wikidata_and_wiki_summary(&state.client, imdb_id)
    );

    let tv_genres = tv_maze.as_ref().map(|t| t.genres.clone()).unwrap_or_default();
    let wd_genres = wikidata.as_ref().map(|w| w.genres.clone()).unwrap_or_default();
    let genres = if !tv_genres.is_empty() {
        tv_genres
    } else {
        wd_genres
    };

    let details = ImdbTitleDetails {
        base,
        director: wikidata.as_ref().and_then(|w| w.director.clone()),
        genres,
        runtime_minutes: tv_maze
            .as_ref()
            .and_then(|t| t.runtime_minutes)
            .or_else(|| wikidata.as_ref().and_then(|w| w.runtime_minutes)),
        plot: tv_maze
            .as_ref()
            .and_then(|t| t.plot.clone())
            .or_else(|| wikidata.as_ref().and_then(|w| w.plot.clone())),
        external_rating: tv_maze.as_ref().and_then(|t| t.external_rating),
        network_or_studio: tv_maze.as_ref().and_then(|t| t.network_or_studio.clone()),
        series_status: tv_maze.as_ref().and_then(|t| t.series_status.clone()),
        total_seasons: tv_maze.as_ref().and_then(|t| t.total_seasons),
        total_episodes: tv_maze.as_ref().and_then(|t| t.total_episodes),
        seasons: tv_maze.map(|t| t.seasons).unwrap_or_default(),
    };

    {
        let mut cache = state.detail_cache.write().await;
        cache.insert(
            imdb_id.to_string(),
            CacheEntry {
                value: details.clone(),
                expires_at: Instant::now() + DETAIL_TTL,
            },
        );
    }

    Ok(Some(details))
}

fn json_response(status: StatusCode, payload: serde_json::Value) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "application/json; charset=utf-8")
        .body(serde_json::to_vec(&payload).unwrap_or_default())
        .unwrap()
}

fn text_response(status: StatusCode, message: &str) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "text/plain; charset=utf-8")
        .body(message.as_bytes().to_vec())
        .unwrap()
}

async fn api_search(state: &AppState, params: &HashMap<String, String>) -> Response<Vec<u8>> {
    let raw_query = params
        .get("q")
        .map(|s| s.trim().to_string())
        .unwrap_or_default();
    let type_filter = params
        .get("type")
        .map(String::as_str)
        .unwrap_or("all");

    if raw_query.is_empty() || raw_query.chars().count() > 100 {
        return json_response(
            StatusCode::BAD_REQUEST,
            serde_json::json!({ "error": "Provide a search query between 1 and 100 characters." }),
        );
    }

    match fetch_imdb_suggestions(state, &raw_query).await {
        Ok(mut results) => {
            if type_filter == "movie" || type_filter == "series" {
                results.retain(|item| item.media_type == type_filter);
            }
            json_response(StatusCode::OK, serde_json::json!({ "results": results }))
        }
        Err(err) => {
            eprintln!("IMDb search failed: {}", err);
            json_response(
                StatusCode::BAD_GATEWAY,
                serde_json::json!({ "error": "Unable to reach IMDb catalog right now." }),
            )
        }
    }
}

async fn api_featured(state: &AppState) -> Response<Vec<u8>> {
    let mut set = tokio::task::JoinSet::new();
    for (idx, id) in FEATURED_QUERIES.iter().enumerate() {
        let st = state.clone();
        let query_id = (*id).to_string();
        set.spawn(async move {
            let list = fetch_imdb_suggestions(&st, &query_id)
                .await
                .unwrap_or_default();
            let picked = list
                .iter()
                .find(|item| item.imdb_id == query_id)
                .cloned()
                .or_else(|| list.into_iter().next());
            (idx, picked)
        });
    }

    let mut ordered: Vec<Option<ImdbSearchResult>> = vec![None; FEATURED_QUERIES.len()];
    while let Some(joined) = set.join_next().await {
        if let Ok((idx, item)) = joined {
            if idx < ordered.len() {
                ordered[idx] = item;
            }
        }
    }

    let mut seen = HashSet::new();
    let results: Vec<ImdbSearchResult> = ordered
        .into_iter()
        .flatten()
        .filter(|item| seen.insert(item.imdb_id.clone()))
        .collect();

    json_response(StatusCode::OK, serde_json::json!({ "results": results }))
}

async fn api_title_details(state: &AppState, imdb_id: &str) -> Response<Vec<u8>> {
    let trimmed = imdb_id.trim();
    if !is_valid_imdb_id(trimmed) {
        return json_response(
            StatusCode::BAD_REQUEST,
            serde_json::json!({ "error": "Invalid IMDb title ID." }),
        );
    }

    match fetch_imdb_title_details(state, trimmed).await {
        Ok(Some(details)) => {
            json_response(StatusCode::OK, serde_json::json!({ "title": details }))
        }
        Ok(None) => json_response(
            StatusCode::NOT_FOUND,
            serde_json::json!({ "error": "Title not found in IMDb catalog." }),
        ),
        Err(err) => {
            eprintln!("IMDb title detail failed: {}", err);
            json_response(
                StatusCode::BAD_GATEWAY,
                serde_json::json!({ "error": "Unable to fetch IMDb title metadata." }),
            )
        }
    }
}

/// While set, we do not contact Wikidata for suggestions (after a rate-limit response).
static WIKIDATA_BLOCKED_UNTIL: std::sync::Mutex<Option<Instant>> = std::sync::Mutex::new(None);

/// Run one similarity query against Wikidata. Returns (imdb id, score, popularity).
/// Errors (rate limit, network, bad response) are reported as `Err` so the caller can
/// tell "no matches" apart from "Wikidata unavailable".
async fn run_similar_query(
    client: &reqwest::Client,
    sparql: String,
) -> Result<Vec<(String, f64, f64)>, String> {
    if let Ok(guard) = WIKIDATA_BLOCKED_UNTIL.lock() {
        if let Some(until) = *guard {
            if until > Instant::now() {
                return Err("Wikidata rate limit cooldown active".to_string());
            }
        }
    }

    let url = format!(
        "https://query.wikidata.org/sparql?format=json&query={}",
        percent_encode(&sparql)
    );

    for attempt in 0..2 {
        let res = client
            .get(&url)
            .header("User-Agent", "CineTrackrApp/1.0 (https://localhost)")
            .header("Accept", "application/sparql-results+json")
            .timeout(Duration::from_secs(25))
            .send()
            .await
            .map_err(|err| {
                let kind = if err.is_timeout() { "timed out" } else { "network error" };
                let err = err.without_url();
                let mut msg = format!("request failed ({kind}): {err}");
                let mut source = std::error::Error::source(&err);
                while let Some(inner) = source {
                    msg.push_str(&format!(" <- {inner}"));
                    source = inner.source();
                }
                msg
            })?;

        let status = res.status();
        if status.as_u16() == 429 {
            let wait = res
                .headers()
                .get("retry-after")
                .and_then(|v| v.to_str().ok())
                .and_then(|v| v.trim().parse::<u64>().ok())
                .unwrap_or(5);
            if attempt == 0 && wait <= 10 {
                tokio::time::sleep(Duration::from_secs(wait + 1)).await;
                continue;
            }
            if let Ok(mut guard) = WIKIDATA_BLOCKED_UNTIL.lock() {
                *guard = Some(Instant::now() + Duration::from_secs(wait.clamp(30, 300)));
            }
            return Err(format!("Wikidata is rate limiting requests (retry after {wait}s)"));
        }
        if !status.is_success() {
            return Err(format!("Wikidata returned HTTP {status}"));
        }

        let json: serde_json::Value = res
            .json()
            .await
            .map_err(|err| format!("bad Wikidata response: {err}"))?;

        let rows = json["results"]["bindings"]
            .as_array()
            .map(|rows| {
                rows.iter()
                    .filter_map(|row| {
                        let id = row["imdb"]["value"].as_str()?;
                        if !is_valid_imdb_id(id) {
                            return None;
                        }
                        let score = row["score"]["value"]
                            .as_str()
                            .and_then(|v| v.parse::<f64>().ok())
                            .unwrap_or(0.0);
                        let links = row["links"]["value"]
                            .as_str()
                            .and_then(|v| v.parse::<f64>().ok())
                            .unwrap_or(0.0);
                        Some((id.to_string(), score, links))
                    })
                    .collect()
            })
            .unwrap_or_default();
        return Ok(rows);
    }

    Err("Wikidata request did not complete".to_string())
}

/// Ask Wikidata for titles that share a director, writer or cast member with `imdb_id`.
/// To stay within Wikidata's rate limits the queries run one after another, and the
/// heavier cast query only runs when crew matches alone are too few.
async fn fetch_similar_imdb_ids(
    client: &reqwest::Client,
    imdb_id: &str,
    media_type: &str,
) -> Result<Vec<String>, String> {
    const MOVIE_CLASSES: &str = "wd:Q11424 wd:Q202866 wd:Q93204 wd:Q506240 wd:Q226730";
    const SERIES_CLASSES: &str = "wd:Q5398426 wd:Q1259759 wd:Q117467246 wd:Q63952888";
    let classes = match media_type {
        "series" => SERIES_CLASSES.to_string(),
        "movie" => MOVIE_CLASSES.to_string(),
        _ => format!("{} {}", MOVIE_CLASSES, SERIES_CLASSES),
    };

    // Every UNION branch is self-contained and anchored on the source title (?src), so
    // Wikidata starts from that one item instead of scanning all directors/actors.
    let class_filter = classes
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(", ");
    let branch = |prop: &str, weight: u32, min_links: u32| {
        format!(
            r#"{{ ?src wdt:P345 "{id}". ?src wdt:{prop} ?p. ?item wdt:{prop} ?p.
                  FILTER(?item != ?src)
                  ?item wdt:P31 ?class. FILTER(?class IN ({class_filter}))
                  ?item wdt:P345 ?imdb.
                  ?item wikibase:sitelinks ?sl. FILTER(?sl >= {min_links})
                  BIND({weight} AS ?w) }}"#,
            id = imdb_id,
            prop = prop,
            class_filter = class_filter,
            min_links = min_links,
            weight = weight
        )
    };
    let wrap = |body: String| {
        format!(
            "SELECT ?imdb (SUM(?w) AS ?score) (MAX(?sl) AS ?links) WHERE {{ {} }} \
             GROUP BY ?imdb ORDER BY DESC(?score) DESC(?links) LIMIT 24",
            body
        )
    };

    let crew = wrap(format!("{} UNION {}", branch("P57", 4, 6), branch("P58", 3, 6)));
    let crew_rows = run_similar_query(client, crew).await?;

    let mut cast_rows: Vec<(String, f64, f64)> = Vec::new();
    if crew_rows.len() < 8 {
        let cast = wrap(branch("P161", 2, 15));
        match run_similar_query(client, cast).await {
            Ok(rows) => cast_rows = rows,
            Err(err) => {
                // Crew matches alone are still useful; only fail if we have nothing at all.
                eprintln!("[cinetrackr] similar {}: cast query failed: {}", imdb_id, err);
                if crew_rows.is_empty() {
                    return Err(err);
                }
            }
        }
    }
    eprintln!(
        "[cinetrackr] similar {}: {} crew matches, {} cast matches",
        imdb_id,
        crew_rows.len(),
        cast_rows.len()
    );

    let mut merged: HashMap<String, (f64, f64)> = HashMap::new();
    for (id, score, links) in crew_rows.into_iter().chain(cast_rows) {
        let entry = merged.entry(id).or_insert((0.0, 0.0));
        entry.0 += score;
        entry.1 = entry.1.max(links);
    }

    let mut ranked: Vec<(String, f64, f64)> = merged
        .into_iter()
        .map(|(id, (score, links))| (id, score, links))
        .collect();
    ranked.sort_by(|a, b| {
        b.1.partial_cmp(&a.1)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then(b.2.partial_cmp(&a.2).unwrap_or(std::cmp::Ordering::Equal))
    });
    Ok(ranked.into_iter().take(24).map(|(id, _, _)| id).collect())
}

async fn api_similar_titles(
    state: &AppState,
    imdb_id: &str,
    params: &HashMap<String, String>,
) -> Response<Vec<u8>> {
    let trimmed = imdb_id.trim();
    if !is_valid_imdb_id(trimmed) {
        return json_response(
            StatusCode::BAD_REQUEST,
            serde_json::json!({ "error": "Invalid IMDb title ID." }),
        );
    }
    let media_type = match params.get("type").map(String::as_str) {
        Some("movie") => "movie",
        Some("series") => "series",
        _ => "all",
    };

    let cache_key = format!("{}:{}", trimmed, media_type);
    {
        let cache = state.similar_cache.read().await;
        if let Some(entry) = cache.get(&cache_key) {
            if entry.expires_at > Instant::now() {
                return json_response(
                    StatusCode::OK,
                    serde_json::json!({ "results": entry.value }),
                );
            }
        }
    }

    let ids = match fetch_similar_imdb_ids(&state.client, trimmed, media_type).await {
        Ok(ids) => ids,
        Err(err) => {
            eprintln!("[cinetrackr] similar {}: {}", trimmed, err);
            return json_response(
                StatusCode::SERVICE_UNAVAILABLE,
                serde_json::json!({ "error": "Wikidata is busy right now." }),
            );
        }
    };

    let mut set = tokio::task::JoinSet::new();
    for (idx, id) in ids.iter().enumerate() {
        let st = state.clone();
        let wanted = id.clone();
        set.spawn(async move {
            let list = fetch_imdb_suggestions(&st, &wanted).await.unwrap_or_default();
            (idx, list.into_iter().find(|item| item.imdb_id == wanted))
        });
    }

    let mut ordered: Vec<Option<ImdbSearchResult>> = vec![None; ids.len()];
    while let Some(joined) = set.join_next().await {
        if let Ok((idx, item)) = joined {
            if idx < ordered.len() {
                ordered[idx] = item;
            }
        }
    }

    let mut seen = HashSet::new();
    let results: Vec<ImdbSearchResult> = ordered
        .into_iter()
        .flatten()
        .filter(|item| item.imdb_id != trimmed)
        .filter(|item| media_type == "all" || item.media_type == media_type)
        .filter(|item| seen.insert(item.imdb_id.clone()))
        .take(12)
        .collect();

    eprintln!(
        "[cinetrackr] similar {}: {} candidates, {} shown",
        trimmed,
        ids.len(),
        results.len()
    );

    if !results.is_empty() {
        let mut cache = state.similar_cache.write().await;
        cache.insert(
            cache_key,
            CacheEntry {
                value: results.clone(),
                expires_at: Instant::now() + SIMILAR_TTL,
            },
        );
    }

    json_response(StatusCode::OK, serde_json::json!({ "results": results }))
}

async fn api_poster_proxy(
    state: &AppState,
    params: &HashMap<String, String>,
) -> Response<Vec<u8>> {
    let raw_url = params.get("url").cloned().unwrap_or_default();
    let is_allowed_host = raw_url.starts_with("https://m.media-amazon.com/images/")
        || raw_url.starts_with("https://ia.media-imdb.com/images/")
        || raw_url.starts_with("https://static.tvmaze.com/uploads/images/");

    if !is_allowed_host {
        return text_response(StatusCode::BAD_REQUEST, "Invalid poster URL.");
    }

    let upstream = match state
        .client
        .get(&raw_url)
        .header("User-Agent", "Mozilla/5.0")
        .timeout(Duration::from_secs(6))
        .send()
        .await
    {
        Ok(res) => res,
        Err(_) => return text_response(StatusCode::BAD_GATEWAY, "Failed to load poster."),
    };

    if !upstream.status().is_success() {
        let code = StatusCode::from_u16(upstream.status().as_u16())
            .unwrap_or(StatusCode::BAD_GATEWAY);
        return text_response(code, "Poster unavailable.");
    }

    let content_type = upstream
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("image/jpeg")
        .to_string();

    let Ok(bytes) = upstream.bytes().await else {
        return text_response(StatusCode::BAD_GATEWAY, "Failed to load poster.");
    };

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CACHE_CONTROL, "public, max-age=86400")
        .body(bytes.to_vec())
        .unwrap()
}

fn static_asset_response(raw_path: &str) -> Response<Vec<u8>> {
    let trimmed = raw_path.trim_start_matches('/');
    let requested = if trimmed.is_empty() {
        "index.html"
    } else {
        trimmed
    };

    if let Some(asset) = Assets::get(requested) {
        let mime = if requested == "index.html" {
            "text/html; charset=utf-8".to_string()
        } else {
            mime_guess::from_path(requested)
                .first_or_octet_stream()
                .as_ref()
                .to_string()
        };
        return Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, mime)
            .body(asset.data.into_owned())
            .unwrap();
    }

    if let Some(index) = Assets::get("index.html") {
        return Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
            .body(index.data.into_owned())
            .unwrap();
    }

    text_response(StatusCode::NOT_FOUND, "Frontend dist assets not found.")
}

async fn handle_protocol_request(
    state: &AppState,
    request: Request<Vec<u8>>,
) -> Response<Vec<u8>> {
    let path = request.uri().path();
    let params = parse_query_params(request.uri().query());

    if path == "/api/imdb/search" {
        return api_search(state, &params).await;
    }
    if path == "/api/imdb/featured" {
        return api_featured(state).await;
    }
    if let Some(imdb_id) = path.strip_prefix("/api/imdb/title/") {
        return api_title_details(state, imdb_id.trim_end_matches('/')).await;
    }
    if let Some(imdb_id) = path.strip_prefix("/api/imdb/similar/") {
        return api_similar_titles(state, imdb_id.trim_end_matches('/'), &params).await;
    }
    if path == "/api/imdb/poster" {
        return api_poster_proxy(state, &params).await;
    }

    static_asset_response(path)
}

fn app_data_dir() -> PathBuf {
    let base = env::var_os("XDG_DATA_HOME")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .or_else(|| env::var_os("HOME").map(|h| PathBuf::from(h).join(".local/share")))
        .unwrap_or_else(|| PathBuf::from("."));
    let dir = base.join("cinetrackr");
    let _ = fs::create_dir_all(&dir);
    dir
}

/// Read GNOME's light/dark preference from the XDG settings portal
/// (org.freedesktop.appearance color-scheme: 1 = dark, 2 = light, 0 = no preference).
/// The portal works inside Flatpak without any extra permissions.
#[cfg(target_os = "linux")]
fn portal_prefers_dark(proxy: &gio::DBusProxy) -> Option<bool> {
    use gio::prelude::*;
    let args = (
        "org.freedesktop.appearance".to_string(),
        "color-scheme".to_string(),
    )
        .to_variant();
    let reply = proxy
        .call_sync(
            "Read",
            Some(&args),
            gio::DBusCallFlags::NONE,
            2000,
            gio::Cancellable::NONE,
        )
        .ok()?;
    // The portal wraps the value in one or two variants depending on its version.
    let mut value = reply.child_value(0);
    while let Some(inner) = value.as_variant() {
        value = inner;
    }
    value.get::<u32>().map(|n| n == 1)
}

/// Follow GNOME's light/dark preference now and whenever it changes.
/// Sets the GTK title bar theme and calls `on_change(dark)` so the page can follow too.
/// Returns the current preference.
#[cfg(target_os = "linux")]
fn watch_system_theme(on_change: std::rc::Rc<dyn Fn(bool)>) -> bool {
    use gio::prelude::*;
    use gtk::prelude::GtkSettingsExt;

    let proxy = match gio::DBusProxy::for_bus_sync(
        gio::BusType::Session,
        gio::DBusProxyFlags::DO_NOT_LOAD_PROPERTIES,
        None,
        "org.freedesktop.portal.Desktop",
        "/org/freedesktop/portal/desktop",
        "org.freedesktop.portal.Settings",
        gio::Cancellable::NONE,
    ) {
        Ok(proxy) => proxy,
        Err(err) => {
            eprintln!("[cinetrackr] settings portal unavailable: {err}");
            return false;
        }
    };

    let initial = portal_prefers_dark(&proxy);
    eprintln!("[cinetrackr] system dark mode via portal: {:?}", initial);

    let apply = std::rc::Rc::new(move |dark: bool| {
        if let Some(gtk_settings) = gtk::Settings::default() {
            gtk_settings.set_gtk_application_prefer_dark_theme(dark);
        }
        on_change(dark);
    });

    let initial_dark = initial.unwrap_or(false);
    apply(initial_dark);

    // GIO requires the signal handler to be Send + Sync, so it only forwards the new value
    // through a channel; the GTK main thread picks it up below and applies it.
    let (tx, rx) = std::sync::mpsc::channel::<bool>();
    let tx = std::sync::Mutex::new(tx);
    proxy.connect_g_signal(move |proxy, _sender, signal, params| {
        if signal != "SettingChanged" {
            return;
        }
        let namespace = params.child_value(0);
        let key = params.child_value(1);
        if namespace.str() == Some("org.freedesktop.appearance")
            && key.str() == Some("color-scheme")
        {
            let dark = portal_prefers_dark(proxy).unwrap_or(false);
            if let Ok(tx) = tx.lock() {
                let _ = tx.send(dark);
            }
        }
    });

    gio::glib::timeout_add_local(std::time::Duration::from_millis(250), move || {
        while let Ok(dark) = rx.try_recv() {
            eprintln!("[cinetrackr] system dark mode changed: {dark}");
            apply(dark);
        }
        gio::glib::ControlFlow::Continue
    });

    // Keep the proxy (and its signal handler) alive for the whole run.
    std::mem::forget(proxy);
    initial_dark
}

fn main() {
    eprintln!("[cinetrackr] CineTrackr {} starting", env!("CARGO_PKG_VERSION"));
    let tokio_rt = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .expect("Failed to create async runtime");

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .build()
        .expect("Failed to construct HTTP client");

    let state = AppState {
        client,
        search_cache: Arc::new(RwLock::new(HashMap::new())),
        detail_cache: Arc::new(RwLock::new(HashMap::new())),
        similar_cache: Arc::new(RwLock::new(HashMap::new())),
    };

    let event_loop = EventLoop::new();

    // Holds the webview so the theme watcher can push light/dark changes into the page.
    let webview_slot: std::rc::Rc<std::cell::RefCell<Option<wry::WebView>>> =
        std::rc::Rc::new(std::cell::RefCell::new(None));

    #[cfg(target_os = "linux")]
    let system_dark = {
        let slot = webview_slot.clone();
        watch_system_theme(std::rc::Rc::new(move |dark: bool| {
            if let Some(webview) = slot.borrow().as_ref() {
                let _ = webview.evaluate_script(&format!(
                    "window.__systemDark = {dark}; \
                     if (window.__applySystemTheme) window.__applySystemTheme({dark});"
                ));
            }
        }))
    };
    #[cfg(not(target_os = "linux"))]
    let system_dark = false;
    let window = WindowBuilder::new()
        .with_title("CineTrackr")
        .with_inner_size(LogicalSize::new(1320.0, 860.0))
        .with_min_inner_size(LogicalSize::new(860.0, 620.0))
        .build(&event_loop)
        .expect("Failed to create CineTrackr window");

    let mut web_context = WebContext::new(Some(app_data_dir()));
    let rt_handle = tokio_rt.handle().clone();

    let builder = WebViewBuilder::with_web_context(&mut web_context)
        .with_initialization_script(&format!("window.__systemDark = {system_dark};"))
        .with_initialization_script(
            r#"
            document.addEventListener('click', function (e) {
              var link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
              if (!link) return;
              var href = link.getAttribute('href') || '';
              if (/^https?:\/\//i.test(href) && link.target === '_blank') {
                e.preventDefault();
                window.location.href = link.href;
              }
            }, true);
            "#,
        )
        .with_navigation_handler(|url| {
            if url.starts_with("cinetrackr://")
                || url.starts_with("http://cinetrackr.")
                || url.starts_with("https://cinetrackr.")
            {
                return true;
            }
            if url.starts_with("https://") || url.starts_with("http://") {
                let _ = Command::new("xdg-open").arg(&url).spawn();
            }
            false
        })
        .with_download_started_handler(|_url, destination| {
            if let Some(parent) = destination.parent() {
                let _ = fs::create_dir_all(parent);
            }
            true
        })
        .with_asynchronous_custom_protocol("cinetrackr".into(), move |_webview_id, request, responder| {
            let state_ref = state.clone();
            rt_handle.spawn(async move {
                let response = handle_protocol_request(&state_ref, request).await;
                responder.respond(response);
            });
        })
        .with_url("cinetrackr://localhost/");

    #[cfg(any(
        target_os = "windows",
        target_os = "macos",
        target_os = "ios",
        target_os = "android"
    ))]
    let webview = builder
        .build(&window)
        .expect("Failed to create CineTrackr webview");

    #[cfg(not(any(
        target_os = "windows",
        target_os = "macos",
        target_os = "ios",
        target_os = "android"
    )))]
    let webview = {
        use tao::platform::unix::WindowExtUnix;
        use wry::WebViewBuilderExtUnix;
        let vbox = window.default_vbox().expect("GTK container unavailable");
        builder
            .build_gtk(vbox)
            .expect("Failed to create CineTrackr GTK webview")
    };

    *webview_slot.borrow_mut() = Some(webview);

    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;
        if let Event::WindowEvent {
            event: WindowEvent::CloseRequested,
            ..
        } = event
        {
            *control_flow = ControlFlow::Exit;
        }
    });
}
