-- Report price: Rs 2,999 -> Rs 1,499 (tax-inclusive paise). Paid orders keep their snapshotted amount.

update public.products
   set price_paise = 149900
 where sku in ('report-residential', 'report-industrial', 'report-commercial');
