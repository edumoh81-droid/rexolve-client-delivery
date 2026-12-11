create policy "Admins manage project files storage" on storage.objects for all to authenticated
  using (bucket_id = 'project-files' and (select public.has_role((select auth.uid()), 'admin')))
  with check (bucket_id = 'project-files' and (select public.has_role((select auth.uid()), 'admin')));