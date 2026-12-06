CREATE TABLE records (
  profile TEXT NOT NULL,
  scope TEXT NOT NULL,
  date TEXT NOT NULL,
  entry TEXT NOT NULL,
  PRIMARY KEY (profile, scope, date)
);
