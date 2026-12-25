CREATE TABLE release_info(id INTEGER PRIMARY KEY CHECK(id=1), release TEXT NOT NULL);
CREATE TABLE entry(id TEXT PRIMARY KEY, display TEXT NOT NULL, homograph TEXT,
 pronunciation TEXT, variants TEXT NOT NULL CHECK(json_valid(variants)),
 senses TEXT NOT NULL CHECK(json_valid(senses)), parent TEXT REFERENCES entry(id));
CREATE TABLE term(language TEXT NOT NULL,kind TEXT NOT NULL,key TEXT NOT NULL,
 entry_id TEXT NOT NULL REFERENCES entry(id),ordinal INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(language,kind,key,entry_id,ordinal)) WITHOUT ROWID;