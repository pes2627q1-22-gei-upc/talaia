-- La retirada conserva l'ocurrència i les referències dels plans.
alter table public.esdeveniments_astronomics
  add column publicat boolean not null default true;
