-- The court is now called Flick n' Dink. Renames it only if the owner hasn't already.
alter table public.settings alter column court_name set default 'Flick n'' Dink';
update public.settings set court_name = 'Flick n'' Dink' where court_name = 'Dink n'' Drive';
