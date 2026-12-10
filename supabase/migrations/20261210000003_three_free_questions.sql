-- Each report includes 3 free follow-up questions (was 1), as promised on the landing page.
-- The quota trigger reads products.free_questions, so existing delivered reports get the new limit too.

alter table public.products alter column free_questions set default 3;

update public.products
   set free_questions = 3
 where sku in ('report-residential', 'report-industrial', 'report-commercial');
