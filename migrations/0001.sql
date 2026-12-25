CREATE TABLE IF NOT EXISTS papers(id INTEGER PRIMARY KEY, title TEXT NOT NULL, published INT NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS attempts(id INTEGER PRIMARY KEY, paper INT REFERENCES papers(id), student TEXT, started INT, deadline INT, state TEXT, rev INT DEFAULT 0, finished INT, status TEXT, score REAL, UNIQUE(paper,student));
CREATE INDEX IF NOT EXISTS pending ON attempts(finished,deadline);
CREATE INDEX IF NOT EXISTS rankings ON attempts(paper,status,score);
