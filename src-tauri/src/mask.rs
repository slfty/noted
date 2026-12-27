//! Hides credentials before notes leave the notebook. The same secret always
//! gets the same placeholder, so a reader can still tell that two are equal.
use regex::{Captures, Regex};
use std::collections::HashMap;
use std::sync::OnceLock;

struct Rule {
    label: &'static str,
    /// Group 1 (optional) is kept, group 2 is the secret.
    re: Regex,
}

fn rules() -> &'static [Rule] {
    static RULES: OnceLock<Vec<Rule>> = OnceLock::new();
    RULES.get_or_init(|| {
        let secret_name = r"[\w.-]*(?:passw(?:or)?d|passwd|pwd|secret|token|api[_-]?key|private[_-]?key|session[_-]?id|sessid|csrf|xsrf)[\w-]*";
        let rule = |label, pattern: &str| Rule { label, re: Regex::new(pattern).expect("valid mask rule") };
        vec![
            rule("PRIVATE_KEY", r"()(?s:(-----BEGIN [A-Z ]*PRIVATE KEY-----.*?(?:-----END [A-Z ]*PRIVATE KEY-----|\z)))"),
            rule("CREDENTIAL", r#"(?im)((?:^|['"\s])(?:proxy-)?authorization['"]?\s*:\s*['"]?(?:(?:bearer|basic|token|digest)\s+)?)([^\s'"\[][^'"\r\n]*)"#),
            rule("CREDENTIAL", r#"(?im)((?:^|['"])x-[\w-]*(?:key|token|auth|secret|session)[\w-]*\s*:\s*)([^\s'"\[][^'"\r\n]*)"#),
            rule("JWT", r"()(\beyJ[\w-]{8,}\.[\w-]{4,}(?:\.[\w-]*)?)"),
            rule("KEY", r"()(\b(?:sk-[\w-]{16,}|sk_(?:live|test)_\w{10,}|rk_live_\w{10,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|xox[abprs]-[\w-]{10,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{30,}|npm_\w{30,}))"),
            rule("PASSWORD", r"([a-z][a-z0-9+.-]*://[^\s/:@]*:)([^\s/@\[]+)@"),
            rule("SECRET", &format!(r#"(?i)(["']{secret_name}["']\s*:\s*["'])([^"'\[][^"'\r\n]*)"#)),
            rule("SECRET", &format!(r#"(?i)(\b{secret_name}["']?\s*[:=]\s*["']?)([^\s"'&;<>\[\]]{{3,}})"#)),
        ]
    })
}

fn cookie_line() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r#"(?im)((?:^|['"\s])(set-)?cookie['"]?\s*:\s*['"]?)([^'"\r\n]+)"#)
            .expect("valid cookie rule")
    })
}

#[derive(Default)]
pub struct Masker {
    seen: HashMap<String, String>,
    counts: HashMap<&'static str, usize>,
}

impl Masker {
    pub fn count(&self) -> usize {
        self.seen.len()
    }

    /// The secret behind a placeholder, if this masker made it.
    pub fn secret(&self, placeholder: &str) -> Option<&str> {
        self.seen
            .iter()
            .find(|(_, text)| *text == placeholder)
            .map(|(secret, _)| secret.as_str())
    }

    fn placeholder(&mut self, label: &'static str, secret: &str) -> String {
        if let Some(found) = self.seen.get(secret) {
            return found.clone();
        }
        let n = self.counts.entry(label).or_default();
        *n += 1;
        let text = format!("[MASKED_{label}_{n}]");
        self.seen.insert(secret.to_string(), text.clone());
        text
    }

    pub fn mask(&mut self, text: &str) -> String {
        let mut out = cookie_line()
            .replace_all(text, |c: &Captures| {
                let is_set = c.get(2).is_some();
                let pairs: Vec<String> = c[3]
                    .split(';')
                    .enumerate()
                    .map(|(i, part)| match part.split_once('=') {
                        // Set-Cookie: only the first pair is the cookie, the rest are attributes.
                        Some((name, value)) if !value.trim().is_empty() && !(is_set && i > 0) => {
                            format!("{name}={}", self.placeholder("COOKIE", value.trim()))
                        }
                        _ => part.to_string(),
                    })
                    .collect();
                format!("{}{}", &c[1], pairs.join(";"))
            })
            .into_owned();
        for rule in rules() {
            out = rule
                .re
                .replace_all(&out, |c: &Captures| {
                    let whole = &c[0];
                    let kept = c.get(1).map_or("", |m| m.as_str());
                    let secret = &c[2];
                    let tail = &whole[kept.len() + secret.len()..];
                    format!("{kept}{}{tail}", self.placeholder(rule.label, secret))
                })
                .into_owned();
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hides_common_secrets() {
        let secrets = [
            ("Authorization: Bearer abc.def-123", "abc.def-123"),
            ("authorization: Basic dXNlcjpwYXNz", "dXNlcjpwYXNz"),
            (
                "curl -H 'Authorization: Bearer zzz999' https://a.test",
                "zzz999",
            ),
            ("curl -H \"Cookie: sid=s3cr3t; theme=dark\"", "s3cr3t"),
            ("Set-Cookie: sid=s3cr3t; Path=/; HttpOnly", "s3cr3t"),
            ("X-Api-Key: 0011aabb", "0011aabb"),
            ("{\"password\": \"hunter 2, yes\"}", "hunter 2, yes"),
            ("{\"reset_token\":\"r-1\"}", "r-1"),
            ("user=a&password=p@ss&x=1", "p@ss"),
            ("API_KEY=qwerty", "qwerty"),
            ("postgres://admin:letmein@db.test/x", "letmein"),
            (
                "key ghp_abcdefghijklmnopqrstuvwxyz0123 end",
                "ghp_abcdefghijklmnopqrstuvwxyz0123",
            ),
            (
                "t eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig-x",
                "eyJhbGciOiJIUzI1NiJ9",
            ),
            (
                "-----BEGIN RSA PRIVATE KEY-----\nMIIB\nxx\n-----END RSA PRIVATE KEY-----",
                "MIIB",
            ),
        ];
        for (text, secret) in secrets {
            let out = Masker::default().mask(text);
            assert!(!out.contains(secret), "leaked in: {out}");
            assert!(out.contains("[MASKED_"), "no placeholder in: {out}");
        }
    }

    #[test]
    fn keeps_what_is_not_secret() {
        let out = Masker::default().mask("Set-Cookie: sid=s3cr3t; Path=/; HttpOnly\nPOST /api/teams HTTP/1.1\nHost: app.test\n\nteam_id=42");
        for kept in [
            "Path=/",
            "HttpOnly",
            "POST /api/teams",
            "Host: app.test",
            "team_id=42",
        ] {
            assert!(out.contains(kept), "{kept} missing in {out}");
        }
    }

    #[test]
    fn same_secret_same_placeholder() {
        let mut m = Masker::default();
        let out = m.mask("token=aaa111 token=bbb222\ntoken=aaa111");
        assert_eq!(
            out,
            "token=[MASKED_SECRET_1] token=[MASKED_SECRET_2]\ntoken=[MASKED_SECRET_1]"
        );
        assert_eq!(m.count(), 2);
        assert_eq!(m.mask(&out), out);
    }
}
