/* Sample reports.
   DEFAULT_REPORT is shown for every test that does not have its own report yet.
   To add a real sample for a test:
   1. Put the PDF in the "reports" folder, named by test code, e.g. reports/BI005.pdf
   2. Add a line below:  "TEST-CODE": "reports/FILE-NAME.pdf",
   Always remove patient names, IDs and phone numbers from sample reports. */
window.DEFAULT_REPORT = "reports/sample-report.pdf";
window.SAMPLE_REPORTS = {
  "HE011": "reports/HE011.pdf",
  "CPP00034": "reports/CPP00034.pdf",
  "BI136": "reports/BI136.pdf",
  "HE022": "reports/HE022.pdf",
  "CP0034": "reports/CP0034.pdf",
  "BI127": "reports/BI127.pdf",
  "BI114": "reports/BI114.pdf",
  "BI115": "reports/BI115.pdf",
  "BI036": "reports/BI036.pdf",
  "MB020": "reports/MB020.pdf",
  "BI178": "reports/BI178.pdf",
  "BI258": "reports/BI258.pdf",
  "BI012": "reports/BI012.pdf",
  "CP004": "reports/CP004.pdf",
  "CPP00027": "reports/CPP00027.pdf",
};
