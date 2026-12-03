-- La photo de profil est visible par l'équipe par défaut ; chacun peut
-- toujours la masquer dans Réglages.
alter table profiles alter column avatar_public set default true;
