INSERT OR REPLACE INTO release_info VALUES(1,'v1-demo');
INSERT OR IGNORE INTO entry VALUES
('9e14de14-c99e-4b45-a848-894defefbab5','গরীব',NULL,'gɔrib','["গরিব"]','[{"grammar":null,"native":null,"english":"poor."}]',NULL),
('105934cc-6047-4927-a441-8524316b5c83','অতি',NULL,NULL,'[]','[{"grammar":null,"native":null,"english":"very"},{"grammar":null,"native":null,"english":"many"},{"grammar":null,"native":null,"english":"not proper"}]',NULL),
('23d65cf9-fc19-41d3-a292-41d553b80d92','অতি গরিব',NULL,'gɔrib','[]','[{"grammar":"বি.","native":null,"english":"very poor."}]','105934cc-6047-4927-a441-8524316b5c83');
INSERT OR IGNORE INTO term(language,kind,key,entry_id) SELECT 'kam','exact',display,id FROM entry;
DELETE FROM term WHERE kind='variant' AND key='গরিব' AND entry_id='23d65cf9-fc19-41d3-a292-41d553b80d92';
INSERT OR IGNORE INTO term(language,kind,key,entry_id) VALUES
('kam','joined','অতিগরিব','23d65cf9-fc19-41d3-a292-41d553b80d92'),
('en','equivalent','very','105934cc-6047-4927-a441-8524316b5c83'),
('en','equivalent','poor','9e14de14-c99e-4b45-a848-894defefbab5'),
('kam','variant','গরিব','9e14de14-c99e-4b45-a848-894defefbab5'),
('kam','pronunciation','gɔrib','9e14de14-c99e-4b45-a848-894defefbab5'),
('kam','component','গরিব','23d65cf9-fc19-41d3-a292-41d553b80d92'),
('kam','pronunciation','gɔrib','23d65cf9-fc19-41d3-a292-41d553b80d92'),
('en','equivalent','very poor','23d65cf9-fc19-41d3-a292-41d553b80d92'),
('en','token','poor','23d65cf9-fc19-41d3-a292-41d553b80d92');INSERT OR IGNORE INTO term(language,kind,key,entry_id,ordinal) VALUES
('en','equivalent','many','105934cc-6047-4927-a441-8524316b5c83',1),
('en','equivalent','not proper','105934cc-6047-4927-a441-8524316b5c83',2);
INSERT OR IGNORE INTO term(language,kind,key,entry_id,ordinal) VALUES
('en','token','proper','105934cc-6047-4927-a441-8524316b5c83',2);
