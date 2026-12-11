-- visitors' IP addresses (hashed) that clicked "Allow cookies", so the card isn't shown to them again
CREATE TABLE IF NOT EXISTS consent_ips (
  iph TEXT PRIMARY KEY,
  at TEXT NOT NULL
);
