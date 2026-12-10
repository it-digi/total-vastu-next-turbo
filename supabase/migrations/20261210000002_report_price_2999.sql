-- Report price: Rs 1,499 -> Rs 2,999 (tax-inclusive paise). Paid orders keep their snapshotted amount.

update public.products
   set price_paise = 299900
 where sku in ('report-residential', 'report-industrial', 'report-commercial');
