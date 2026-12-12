-- EP-21 (DT00-61, M2) : clé primaire de private.log_error_rate (advisor no_primary_key). log_error n'écrit que (k) : inchangée.
alter table private.log_error_rate add column id bigint generated always as identity primary key;
