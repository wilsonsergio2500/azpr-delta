# azpr-delta

Generate a **single AI-ready JSON file** describing all changes in an Azure DevOps Pull Request.

## Requirements
- Azure CLI (`az`)
- Azure DevOps extension:
  az extension add --name azure-devops
- Authenticated via `az devops login`

## Install (global)
npm install -g azpr-delta

## Usage
azpr-delta --pr 6138 --out pr-6138.json
