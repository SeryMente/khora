-- Isolated C109 proof. Never execute on a production database.
CREATE TABLE c108_writer_fixture.writer_epoch(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 epoch bigint NOT NULL CHECK(epoch>0),
 active_login name NOT NULL
);
CREATE TABLE c108_writer_fixture.writer_epoch_history(epoch bigint PRIMARY KEY, active_login name NOT NULL UNIQUE);
INSERT INTO c108_writer_fixture.writer_epoch VALUES(true,1,'c108_writer_a');
INSERT INTO c108_writer_fixture.writer_epoch_history VALUES(1,'c108_writer_a');
CREATE TABLE c108_writer_fixture.originals(id text PRIMARY KEY, sha256 text NOT NULL);
CREATE TABLE c108_writer_fixture.checkpoints(id text PRIMARY KEY, revision bigint NOT NULL);
CREATE TABLE c108_writer_fixture.jobs(id text PRIMARY KEY, status text NOT NULL);
CREATE FUNCTION c108_writer_fixture.require_active_writer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog,c108_writer_fixture AS $body$
DECLARE authorized_login name;
BEGIN
 SELECT active_login INTO STRICT authorized_login
 FROM c108_writer_fixture.writer_epoch WHERE singleton FOR SHARE;
 IF session_user <> authorized_login THEN
   RAISE EXCEPTION USING ERRCODE='25006',MESSAGE='khora_writer_not_active';
 END IF;
 RETURN NULL;
END;
$body$;
-- Operator-only CAS. A previously authorized login is never reused, including rollback.
CREATE FUNCTION c108_writer_fixture.switch_writer(expected_epoch bigint,target_login name) RETURNS bigint
LANGUAGE plpgsql SET search_path TO pg_catalog,c108_writer_fixture AS $body$
DECLARE old_epoch bigint;
BEGIN
 SELECT epoch INTO STRICT old_epoch FROM c108_writer_fixture.writer_epoch WHERE singleton FOR UPDATE;
 IF old_epoch<>expected_epoch THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='khora_epoch_changed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=target_login AND rolcanlogin AND NOT rolsuper AND NOT rolcreaterole) THEN
  RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='khora_writer_login_invalid';
 END IF;
 INSERT INTO c108_writer_fixture.writer_epoch_history VALUES(old_epoch+1,target_login);
 UPDATE c108_writer_fixture.writer_epoch SET epoch=old_epoch+1,active_login=target_login WHERE singleton;
 RETURN old_epoch+1;
END;
$body$;
REVOKE ALL ON c108_writer_fixture.writer_epoch,c108_writer_fixture.writer_epoch_history FROM PUBLIC;
REVOKE ALL ON FUNCTION c108_writer_fixture.require_active_writer() FROM PUBLIC;
REVOKE ALL ON FUNCTION c108_writer_fixture.switch_writer(bigint,name) FROM PUBLIC;
CREATE TRIGGER fence_originals BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE
ON c108_writer_fixture.originals FOR EACH STATEMENT EXECUTE FUNCTION c108_writer_fixture.require_active_writer();
CREATE TRIGGER fence_checkpoints BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE
ON c108_writer_fixture.checkpoints FOR EACH STATEMENT EXECUTE FUNCTION c108_writer_fixture.require_active_writer();
CREATE TRIGGER fence_jobs BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE
ON c108_writer_fixture.jobs FOR EACH STATEMENT EXECUTE FUNCTION c108_writer_fixture.require_active_writer();
ALTER TABLE c108_writer_fixture.originals ENABLE ALWAYS TRIGGER fence_originals;
ALTER TABLE c108_writer_fixture.checkpoints ENABLE ALWAYS TRIGGER fence_checkpoints;
ALTER TABLE c108_writer_fixture.jobs ENABLE ALWAYS TRIGGER fence_jobs;
