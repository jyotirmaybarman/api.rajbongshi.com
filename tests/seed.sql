INSERT OR REPLACE INTO release_info VALUES(1,'v1-demo');
INSERT OR IGNORE INTO entry VALUES
('105934cc-6047-4927-a441-8524316b5c83','অতি',NULL,NULL,'[]','[{"grammar":null,"native":null,"english":"very"},{"grammar":null,"native":null,"english":"many"},{"grammar":null,"native":null,"english":"not proper"}]',NULL),
('23d65cf9-fc19-41d3-a292-41d553b80d92','অতি গরিব',NULL,'gɔrib','[]','[{"grammar":"বি.","native":null,"english":"very poor."}]','105934cc-6047-4927-a441-8524316b5c83');
INSERT OR IGNORE INTO term(language,kind,key,entry_id) SELECT 'kam','exact',display,id FROM entry;
INSERT OR IGNORE INTO term(language,kind,key,entry_id) VALUES
('kam','joined','অতিগরিব','23d65cf9-fc19-41d3-a292-41d553b80d92'),
('kam','variant','গরিব','23d65cf9-fc19-41d3-a292-41d553b80d92'),
('kam','pronunciation','gɔrib','23d65cf9-fc19-41d3-a292-41d553b80d92'),
('en','equivalent','very poor','23d65cf9-fc19-41d3-a292-41d553b80d92'),
('en','token','poor','23d65cf9-fc19-41d3-a292-41d553b80d92');