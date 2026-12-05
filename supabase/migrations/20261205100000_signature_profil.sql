-- Signature manuscrite de chaque membre, apposée sur les devis qu'il génère.
alter table profiles add column if not exists signature text;
comment on column profiles.signature is 'Signature manuscrite du membre (image PNG en data URL), apposée sur les devis qu''il génère.';
