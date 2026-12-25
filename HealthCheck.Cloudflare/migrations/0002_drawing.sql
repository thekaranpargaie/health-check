-- The finished page. The timer draws it after each check, so a visit only has to send it.
CREATE TABLE drawing (id INTEGER PRIMARY KEY CHECK (id = 1), at INTEGER NOT NULL, html TEXT NOT NULL);
