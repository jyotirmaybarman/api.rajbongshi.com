CREATE TABLE IF NOT EXISTS release_info(id INTEGER PRIMARY KEY CHECK(id=1),release TEXT NOT NULL,format TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS entry(id TEXT PRIMARY KEY,display TEXT NOT NULL,homograph TEXT,pronunciation TEXT,variants TEXT NOT NULL CHECK(json_valid(variants)),senses TEXT NOT NULL CHECK(json_valid(senses)),parent TEXT,digest TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS search_page(stream TEXT NOT NULL,lo TEXT NOT NULL,hi TEXT NOT NULL,part INTEGER NOT NULL,payload TEXT NOT NULL CHECK(json_valid(payload)),digest TEXT NOT NULL,PRIMARY KEY(stream,hi,part));

