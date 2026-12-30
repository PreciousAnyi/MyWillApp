# Paste into AWS CloudShell (the terminal icon at the top of console.aws.amazon.com).
# Makes a private bucket in Ireland that deletes old backups after 30 days, and a key that can
# only add backups. Prints the four lines to paste into Dokploy > Environment.
(
set -e
export AWS_PAGER="" AWS_DEFAULT_REGION=eu-west-1
B="mywill-backups-$(aws sts get-caller-identity --query Account --output text)"
aws s3api create-bucket --bucket "$B" --create-bucket-configuration LocationConstraint=eu-west-1 >/dev/null
aws s3api put-public-access-block --bucket "$B" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-versioning --bucket "$B" --versioning-configuration Status=Enabled
aws s3api put-bucket-lifecycle-configuration --bucket "$B" --lifecycle-configuration '{"Rules":[{"ID":"delete-old-backups","Status":"Enabled","Filter":{"Prefix":""},"Expiration":{"Days":30},"NoncurrentVersionExpiration":{"NoncurrentDays":7},"AbortIncompleteMultipartUpload":{"DaysAfterInitiation":7}}]}' >/dev/null
aws iam create-user --user-name mywill-backup >/dev/null
aws iam put-user-policy --user-name mywill-backup --policy-name add-backups-only --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":"s3:PutObject","Resource":"arn:aws:s3:::'"$B"'/backups/*"}]}'
read -r ID SECRET <<< "$(aws iam create-access-key --user-name mywill-backup --query 'AccessKey.[AccessKeyId,SecretAccessKey]' --output text)"
printf '\nBACKUP_S3_BUCKET=%s\nBACKUP_S3_REGION=eu-west-1\nBACKUP_S3_KEY_ID=%s\nBACKUP_S3_SECRET=%s\n\n' "$B" "$ID" "$SECRET"
)
