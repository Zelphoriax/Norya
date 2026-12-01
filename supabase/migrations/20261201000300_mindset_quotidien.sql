-- Mindset quotidien : on retient lequel a été affiché en dernier et quand,
-- pour n'en montrer qu'un toutes les 24 h et jamais deux fois de suite le même.
alter table profiles
  add column if not exists mindset_index integer,
  add column if not exists mindset_at    timestamptz;
