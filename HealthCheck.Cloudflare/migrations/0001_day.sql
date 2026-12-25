-- One row for each service, holding its last 24 hours as [[seconds, milliseconds or -1 when down], ...].
-- A visit reads one row for each service and a check writes one, so the free plan is never close to its limits.
CREATE TABLE day (service TEXT PRIMARY KEY, checks TEXT NOT NULL) WITHOUT ROWID;
