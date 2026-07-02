
CREATE POLICY "View attachments if can view solicitation"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'solicitation-attachments'
    AND EXISTS (
      SELECT 1 FROM public.solicitations s
      WHERE s.id::text = split_part(name, '/', 1)
        AND public.can_view_solicitation(auth.uid(), s.requester_id)
    )
  );

CREATE POLICY "Upload attachments if can view solicitation"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'solicitation-attachments'
    AND EXISTS (
      SELECT 1 FROM public.solicitations s
      WHERE s.id::text = split_part(name, '/', 1)
        AND public.can_view_solicitation(auth.uid(), s.requester_id)
    )
  );

CREATE POLICY "Delete own attachments or admin"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'solicitation-attachments'
    AND (owner = auth.uid() OR public.has_role(auth.uid(),'admin'))
  );
