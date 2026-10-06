import re

with open('src/pages/DashboardPage.tsx', 'r') as f:
    content = f.read()

content = re.sub(r'>\s*Today\s*</button>', '>\n                        Daily\n                      </button>', content)
content = re.sub(r'>\s*Month\s*</button>', '>\n                        Monthly\n                      </button>', content)

with open('src/pages/DashboardPage.tsx', 'w') as f:
    f.write(content)

