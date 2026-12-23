# Night Shift EC2 rehearsal

Upload runner.yaml and rehearse.sh to AWS CloudShell in your selected region. Choose a public subnet with outbound internet in the same VPC. The stack uses a Linux t3.medium, 24 GiB of encrypted gp3 storage, a public IPv4 address and Session Manager. EC2, storage, IPv4 and provider charges can apply. The root disk survives a stop/start. Terminating the instance or deleting this stack deletes the root disk, so export run evidence first.

Deploy with your actual VPC and subnet IDs:

    aws sts get-caller-identity
    aws cloudformation deploy --stack-name night-shift-runner --template-file runner.yaml --capabilities CAPABILITY_IAM --parameter-overrides VpcId=vpc-REPLACE SubnetId=subnet-REPLACE
    INSTANCE=$(aws cloudformation describe-stacks --stack-name night-shift-runner --query 'Stacks[0].Outputs[?OutputKey==`InstanceId`].OutputValue | [0]' --output text)

Install the rehearsal script using SSM after the instance appears as Online in Systems Manager. From the CloudShell directory containing rehearse.sh:

    PARAMS=$(jq -n --rawfile s rehearse.sh '{commands:[("printf %s " + ($s|@sh) + " > /usr/local/bin/night-shift-rehearse"),"chmod 755 /usr/local/bin/night-shift-rehearse"]}')
    CMD=$(aws ssm send-command --instance-ids "$INSTANCE" --document-name AWS-RunShellScript --parameters "$PARAMS" --query Command.CommandId --output text)
    aws ssm wait command-executed --command-id "$CMD" --instance-id "$INSTANCE"
    aws ssm start-session --target "$INSTANCE"

In the instance session, wait for bootstrapping and check for success:

    sudo cloud-init status --wait
    ls /srv/night-shift/bootstrap-complete

If the marker is missing, inspect /var/log/cloud-init-output.log. Stack creation alone does not verify the application. Sign in to the model provider on the host as the same user that runs Tirion:

    sudo -iu ubuntu
    export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"
    tirion

Use /setup to configure the Google provider with your own credential, then exit Tirion. Keep credentials out of the template, terminal transcripts and repository. Run:

    night-shift-rehearse

Each attempt uses a fresh app copy and its own output directory. Inspect the Tirion tool trace for its test invocation and the JSON for completion. This is a short rehearsal. The six-hour unattended run and live SonarQube gate are separate milestones. Stop the host from CloudShell between rehearsals:

    aws ec2 stop-instances --instance-ids "$INSTANCE"

## SonarQube Cloud quality gate

Create a dedicated analysis project in the team's SonarQube Cloud organization.
Use a plan that supports branch analysis because the existing fixer sends the
candidate's branch name. Install SonarScanner CLI so `sonar-scanner` is on the
runner's PATH. Set SONAR_HOST_URL, SONAR_ORGANIZATION and SONAR_PROJECT_KEY to
the project settings. Inject SONAR_TOKEN as an environment secret for the
verification process only, with Execute Analysis and permission to read the
result. Keep the token out of prompts, command arguments and run output.

After accepting a patch, check the file policy and run tests before committing.
From a clean checkout on the candidate branch, run the packaged gate script:

    node sonar-gate.mjs /path/to/candidate "$(git -C /path/to/candidate rev-parse HEAD)" src > sonar-gate.json

For a candidate committed in the team monorepo, use
`fixtures/inventory-app/src` as the sources path. Keep the JSON report outside
the candidate workspace. The existing fixer calls the same analysis adapter
and requires a passing gate tied to the exact commit before opening a PR.

## Verified fixes and Omega recovery

Build the root package and install dependencies in both the root and audit-core
packages. Install GitHub CLI, Tirion, and the SonarScanner entry point on the
runner. Set up Tirion's Gemini credential separately.

The team launcher expects the checkout at `/srv/night-shift/repo` and a
private, writable launcher log directory. On that runner, install it with:

    sudo install -d -o ubuntu -g ubuntu -m 700 /srv/night-shift/launcher-logs
    sudo install -m 755 deploy/aws/team-docs-live.sh /usr/local/bin/night-shift-team-docs-live

Run it as ubuntu from Session Manager. Enter the GitHub and SonarQube tokens
at the hidden prompts. To resume, pass the original run ID as the sole
argument. The launcher locks that run while it is active.

    night-shift-team-docs-live
    night-shift-team-docs-live verified-EXAMPLE

Results and the Omega checkpoint are stored in `runs/<run-id>/`. A verified
publication intent is persisted before GitHub is contacted. On replay the
workflow checks the existing pull request against the intended branch, base,
and exact commit. The regression test uses a fake publisher and creates no
real pull requests.

    node --test tests/omega-pr-recovery.test.mjs
