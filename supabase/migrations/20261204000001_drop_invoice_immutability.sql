-- Invoices may now be edited / deleted by the service role and SQL admins (data resets).
drop trigger invoices_no_change on public.invoices;
drop function public.invoices_immutable();
