import { salaryData } from '../../data/salaryDummyData';
import { Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function SalaryManagementPage() {
  const navigate = useNavigate();

  const grossSalary = salaryData.reduce(
    (sum, emp) => sum + emp.grossSalary,
    0
  );

  const totalDeduction = salaryData.reduce(
    (sum, emp) => sum + emp.deduction,
    0
  );

  const finalTransfer = salaryData.reduce(
    (sum, emp) => sum + emp.netSalary,
    0
  );

  return (
    <div className="p-6 space-y-6">

      <div>
        <h1 className="text-3xl font-bold text-white">
          Salary Management
        </h1>

        <p className="text-gray-400">
          Monthly employee salary overview
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-5">

        <div className="bg-green-600 rounded-xl p-5 text-white">
          <h3>Gross Salary</h3>
          <p className="text-3xl font-bold mt-2">
            ₹ {grossSalary.toLocaleString()}
          </p>
        </div>

        <div className="bg-red-600 rounded-xl p-5 text-white">
          <h3>Total Deduction</h3>
          <p className="text-3xl font-bold mt-2">
            ₹ {totalDeduction.toLocaleString()}
          </p>
        </div>

        <div className="bg-blue-600 rounded-xl p-5 text-white">
          <h3>Final Transfer</h3>
          <p className="text-3xl font-bold mt-2">
            ₹ {finalTransfer.toLocaleString()}
          </p>
        </div>

      </div>

      <div className="bg-[#0f172a] border border-slate-700 rounded-xl overflow-hidden">

        <table className="w-full">
          <thead className="bg-slate-800">
            <tr>
              <th className="p-4 text-left">Employee</th>
              <th className="p-4 text-left">Department</th>
              <th className="p-4 text-left">Designation</th>
              <th className="p-4 text-left">Gross Salary</th>
              <th className="p-4 text-left">Status</th>
              <th className="p-4 text-center">Action</th>
            </tr>
          </thead>

          <tbody>
            {salaryData.map((employee) => (
              <tr
                key={employee.id}
                className="border-t border-slate-700"
              >
                <td className="p-4">{employee.name}</td>
                <td className="p-4">{employee.department}</td>
                <td className="p-4">{employee.designation}</td>
                <td className="p-4">
                  ₹ {employee.grossSalary.toLocaleString()}
                </td>

                <td className="p-4">
                  <span
                    className={`px-3 py-1 rounded-full text-xs ${
                      employee.status === 'Generated'
                        ? 'bg-green-600 text-white'
                        : 'bg-yellow-500 text-black'
                    }`}
                  >
                    {employee.status}
                  </span>
                </td>

                <td className="p-4 text-center">
                  <button
                    onClick={() =>
                      navigate(`/salary/${employee.id}`)
                    }
                    className="bg-blue-600 hover:bg-blue-700 p-2 rounded-lg text-white"
                  >
                    <Eye size={18} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>

        </table>

      </div>

    </div>
  );
}