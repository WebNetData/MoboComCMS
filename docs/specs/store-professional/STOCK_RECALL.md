# Traced digital stock recalls (#38)

Each import records an immutable batch of new inventory keys for a product.
Duplicate keys retain their original batch. Historical keys with unknown
provenance retain their safe existing access and replacement paths.

The Store product manager can quarantine an exact imported batch using a
predefined reason. Quarantined codes leave saleable stock and automatic
assignment. Their original paid order remains linked so the manager can
replace a key for the same product and variant using the current replacement
command. Buyer order views and download/access projections suppress recalled
credentials and offer the existing order follow-up route. The buyer receives
one notice for their affected order. A recall does not initiate a refund or
edit the paid amount.

File recall follows the same operational goal using the immutable private
file row and exact historical association. Manual delivery files already
have order and revision attribution. Catalog files require a separate
attribution record because access currently uses a product-level purchase
check. Do not infer prior exposure from today's active file list.
