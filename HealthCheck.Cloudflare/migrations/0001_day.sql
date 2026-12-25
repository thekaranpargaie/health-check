-- One row for each service, holding its last 24 hours as [[seconds, milliseconds or -1 when down], ...].
CREATE TABLE day (service TEXT PRIMARY KEY, checks TEXT NOT NULL) WITHOUT ROWID;
