-- Les prospects attribués à l'administrateur repassent sur « Personne ».
update public.fiches f set responsable_id = null
from public.profiles p where p.id = f.responsable_id and p.role = 'admin';

-- Deux setters rattachés à Closer One Academy.
update public.profiles set agence_id = (select id from public.profiles where email = 'chris.closeroneacademy@gmail.com' and role = 'partenaire'),
  mission = 'setter'
where email in ('noanproo@gmail.com', 'yjaquin6@gmail.com') and role = 'commercial';
